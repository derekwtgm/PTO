'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.6 package U (design sections 7 and 8.3): the Solver analysis panel and the offline report.
//  - view helpers (src/solver-analysis-view-0370m66.js, no browser, no engine): the active solver and how it was chosen; the ETA rows
//    (training: measured deals/s and the deals left; heads-up DCFR: the time model's estimate - not a bound, it can be exceeded; past it
//    "longer than predicted" - and the resource-aware limit, the safety net; no ETA without a measured rate - never guessed); measured rates per stage; the EV run judged; the convergence summary
//    (heads-up exploitability, value stability present or NOT RUN); approximate-abstracted with its label; the explanation rows; the
//    strategy database rows; the refusal text of the panel; the report document and its offline HTML page with the new sections;
//  - the strategy database endpoints of the analysis service (analysis/service-0370m65.cjs createJobs65, a stub engine manager, synthetic
//    store entries made with the store API): list, verify (a corrupted state is removed), export, import (into another store; entries the
//    active engine cannot reuse are skipped unless all), compare, prune (keys, incompatible with the active engine, limits), refusals
//    (400 bad requests, 405, 409 while an engine run is active, 409 without an active engine);
//  - the linked analyzer reports the heads-up solve limit and its time model with the progress event 'hu-solve' (stub engine
//    tests/fixtures/m65/fake-engines/fake-hu-time.sh, Linux);
//  - the browser at 3072 x 1728 CSS px, device scale 1.25 (= 3840 x 2160 at 125 %), Playwright, the layout rules of the 6.5 test
//    (no horizontal scroll, controls >= 24 px, no clipped text, no [object Object] / undefined / NaN) extended to the 6.6 parts:
//    (a) a stub engine (tests/fixtures/m65/fake-engines/fake-536.sh) and synthetic store entries: the active solver line, the strategy
//        database page (list, verify, export, import, compare, prune) and an imported result with its explanations and convergence summary;
//    (b) REAL Linux 5.37 mwcli (EIGHTMAX_M66_MWCLI_537, else SKIPPED): a training with its measured speed and ETA, paused, resumed and
//        cancelled; a linked flop decision with the EV run judged, the measured rates, the convergence summary and the explanations; the
//        strategy database with the trained states; the offline report with the new sections.
// Screenshots (PNG < 2 MB) and one JSON evidence file PER browser test are written ONLY when EIGHTMAX_M66_UI_SHOTS names a directory:
// ui-stub-0370m66.json (stub engine: shots 01, 02) and ui-run-0370m66.json (REAL 5.37: shots 03, 04); each shot names its test and
// engine, each file has an outcome that is PASS only when set after the test's last assertion; local temporary paths are shown as <tmp>
// in the pictures (masked while the picture is taken). The service listens on
// 127.0.0.1 with port 0 only while a test runs. Threads <= 2, memory <= 2048 MiB, one engine run at a time.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
let chromium = null; try { ({ chromium } = require('playwright')); } catch (e) { /* not installed */ }
const ROOT = path.join(__dirname, '..');
const V = require('../src/solver-analysis-view-0370m66.js'), X = require('../src/solver-explain-0370m66.js'), REP = require('../src/solver-analysis-report-0370m65.js'), U65 = require('../src/solver-analysis-ui-0370m65.js');
const R = require('../src/solver-analysis-result.js'), RH = require('../src/recorded-hand.js');
const J65 = require('../analysis/service-0370m65.cjs'), S = require('../analysis/service.cjs'), EM = require('../analysis/engine-manager.cjs'), SS = require('../analysis/strategy-store.cjs'), L = require('../analysis/linked-analyzer.cjs');
const MF = require('../tools/engine-manifest-0370m65.cjs'), TE = require('../tools/trusted-engines-0370m65.cjs'), REC = require('../tools/record-hands-0370m64.cjs');

const FI = path.join(ROOT, 'examples', 'solver-analysis', 'first-integration'), H25 = path.join(ROOT, 'examples', 'solver-analysis', 'hands', 'first-integration-bb-vs-co-open-2.5.jsonl');
const FAKES = path.join(__dirname, 'fixtures', 'm65', 'fake-engines'), HOST = EM.hostPlatform();
const SPEC = fs.readFileSync(path.join(__dirname, 'fixtures', 'm65', 'store', 'river-hu.spec.json'), 'utf8'), SPEC_B8 = fs.readFileSync(path.join(__dirname, 'fixtures', 'm65', 'store', 'deal-stream-b8.spec.json'), 'utf8');
const SCEN = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m64/translate/scenarios.json'), 'utf8')).scenarios;
const record = (name) => { const s = SCEN.find((x) => x.name === name); return REC.runScenario(Object.assign({ label: s.name }, s.script)).record; };
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex'), shaFile = (f) => sha(fs.readFileSync(f));
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p)), rm = (d) => fs.rmSync(d, { recursive: true, force: true });
const NO_SH = process.platform !== 'linux' ? 'the fake engines are /bin/sh scripts (Linux)' : false;
const BA = '536fa4e000000001', BB = '536fa4e0000000bb';   // BA: the build of fake-536.sh
const MW37 = process.env.EIGHTMAX_M66_MWCLI_537 ? path.resolve(process.env.EIGHTMAX_M66_MWCLI_537) : null;
const NO_BROWSER = NO_SH || (chromium && fs.existsSync(path.join(ROOT, 'START.html')) ? false : 'needs Playwright and START.html');
const NO_REAL = NO_BROWSER || (MW37 && fs.existsSync(MW37) ? false : 'needs EIGHTMAX_M66_MWCLI_537 (Linux 5.37 mwcli)');
const SHOTS = process.env.EIGHTMAX_M66_UI_SHOTS && process.env.EIGHTMAX_M66_UI_SHOTS !== '0' ? path.resolve(process.env.EIGHTMAX_M66_UI_SHOTS) : null;
const VIEW = { width: 3072, height: 1728 }, DSF = 1.25;
const fin = (v) => typeof v === 'number' && Number.isFinite(v);

/** A stub engine object for the store API (the shape the engine manager gives). */
const engineObj = (build, rcw) => Object.freeze({ engineId: 'stub-' + build.slice(-2), engineVersion: '5.36', build, identityVerified: true, resultCompatibleWith: rcw || [], canReuse: (b) => b === build || (rcw || []).includes(b) });
/** A synthetic store entry (state bytes of the given text). -> key */
async function putEntry(store, base, specText, deals, engine, bytes) {
  const p = path.join(base, 'state-' + crypto.randomBytes(4).toString('hex')); fs.writeFileSync(p, bytes);
  const r = await store.put({ specText, deals, engine, statePath: p }); assert.equal(r.ok, true, JSON.stringify(r)); return r.key;
}

// ---------------------------------------------------------------------------------------------------- helpers (no browser)
test('M6.6 U view helpers: active solver, ETA, rates, EV judged, convergence, abstracted class, explanations, store rows; refusal text', () => {
  // the active solver and how it was chosen
  const comp = (how) => ({ current: { engineId: 'eightmax-5.37-linux', how }, engines: [{ engineId: 'eightmax-5.37-linux', engineVersion: '5.37', build: 'e8192df0b53af998', status: 'supported' }] });
  for (const how of ['selected', 'default', 'dev-override']) {
    const e = V.engineInEffect(comp(how));
    assert.equal(e.ok, true); assert.equal(e.how, how); assert.equal(e.howText, V.HOW[how]); assert.equal(e.build, 'e8192df0b53af998'); assert.equal(e.version, '5.37');
    assert.equal(e.text, 'Active solver: eightmax-5.37-linux - EightMax 5.37, build e8192df0b53af998 (supported). How it was chosen: ' + V.HOW[how] + '.');
  }
  assert.match(V.engineInEffect({ current: { code: 'engine-none-usable' }, engines: [] }).text, /^Active solver: none usable \(engine-none-usable: /);
  assert.equal(V.engineInEffect(null).ok, false);
  // ETA of a training: measured deals/s and the deals left; none before the first measured chunk; never in another phase
  const tr = (dps) => ({ state: 'running', phase: 'train', request: { timeoutMs: 600000 }, progress: { phase: 'train', run: { dealsDone: 50000, dealsTarget: 200000, dealsPerSecond: dps } } });
  const e1 = V.progressEta(tr(10000));
  assert.equal(e1.etaSeconds, 15); assert.match(e1.basis, /^current training: 150,000 deals left at the measured 10,000 deals\/s$/);
  assert.deepEqual(e1.rows[0], ['Training speed (measured)', '10,000 deals/s']);
  assert.match(e1.rows[1][1], /^about 15 s \(150,000 of 200,000 deals left at the measured speed; the later stages and the EV runs are not included\)$/);
  assert.deepEqual(e1.rows[2], ['Time limit of each engine call', '10 min 00 s (Run: Time limit); a heads-up DCFR solve uses its own resource-aware limit']);
  const e0 = V.progressEta(tr(null)); assert.equal(e0.etaSeconds, null); assert.match(e0.rows[1][1], /^not known yet/);
  const e2 = V.progressEta({ state: 'running', phase: 'ev', progress: { stage: 'ev', run: { dealsDone: 1, dealsTarget: 2, dealsPerSecond: 5 } } });
  assert.equal(e2.etaSeconds, null); assert.match(e2.rows[0][1], /^not known in this phase \(ev\)/);
  assert.deepEqual(V.progressEta({ state: 'done', progress: {} }).rows, []);
  // ETA of a heads-up DCFR solve: an ESTIMATE from the time model (not a bound: a slower machine can exceed it; the time limit is the
  // safety net), and the resource-aware limit; past the prediction it says "longer than predicted", never "0 s"
  const hu = { state: 'running', phase: 'hu-solve', progress: { stage: 'hu-solve', hu: { stage: 1, street: 'river', maxIter: 200, mode: 'resource', limitSeconds: 3600, appliedSeconds: 880, limitedBy: 'remaining analysis time', safety: 4, floorSeconds: 3600, ceilingSeconds: 14400, predictedSeconds: 30, iterationsPerSecond: 6.667, basis: 'model', elapsedMs: 12000 } } };
  const e3 = V.progressEta(hu);
  assert.equal(e3.etaSeconds, 18); assert.equal(e3.overPrediction, false);
  assert.match(e3.basis, /^heads-up DCFR: estimate from the measured time model, 30\.0 s for 200 iterations \(not a bound; it can be exceeded; the time limit is the safety net\)$/);
  assert.match(e3.rows[0][1], /^6\.67 iterations\/s predicted by the measured model/);
  assert.match(e3.rows[1][1], /^about 18 s \(estimate from the time model at 200 iterations; not a bound, it can be exceeded; the time limit is the safety net; the solver may stop earlier at its exploitability target\)$/);
  for (const elapsedMs of [30000, 45000]) {   // at and past the prediction: no ETA, "longer than predicted"
    const ho = JSON.parse(JSON.stringify(hu)); ho.progress.hu.elapsedMs = elapsedMs; const eo = V.progressEta(ho);
    assert.equal(eo.etaSeconds, null); assert.equal(eo.overPrediction, true);
    assert.equal(eo.rows[1][1], 'longer than predicted: ' + V.dur(elapsedMs / 1000) + ' elapsed, the time model estimated 30 s for 200 iterations (not a bound; the time limit below is the safety net)');
    assert.doesNotMatch(eo.rows[1][1], /about 0(\.0)? s|upper bound|at most/);
  }
  assert.doesNotMatch(JSON.stringify(e3), /upper bound|at most/);
  assert.equal(e3.rows[2][1], '1 h 00 min (prediction x safety 4, between 1 h 00 min and 4 h 00 min; applied 14 min 40 s, remaining analysis time)');
  const hx = JSON.parse(JSON.stringify(hu)); hx.progress.hu.predictedSeconds = null; hx.progress.hu.iterationsPerSecond = null; hx.progress.hu.basis = 'no model for this tree';
  assert.equal(V.progressEta(hx).etaSeconds, null); assert.match(V.progressEta(hx).rows[0][1], /^no model prediction \(no model for this tree\)$/);
  assert.equal(V.dur(59.4), '59 s'); assert.equal(V.dur(0.47), '0.47 s'); assert.equal(V.dur(0.004), '0.00 s'); assert.equal(V.dur(4.04), '4 s'); assert.equal(V.dur(0), '0 s'); assert.equal(V.dur(185), '3 min 05 s'); assert.equal(V.dur(3720), '1 h 02 min'); assert.equal(V.dur(null), '-');
  // measured rates per stage (deals/s, iterations/s); a store hit trained nothing
  const res = { linked: { stages: [
    { index: 0, street: 'preflop', route: 'preflop-mccfr', deals: 20000, measurements: { trainMs: 2000 } },
    { index: 1, street: 'flop', route: 'mw-mccfr-postflop', deals: 20000, measurements: { trainMs: 1000, store: { hit: 'exact' } } },
    { index: 2, street: 'river', route: 'hu-dcfr', final: true, iterations: 150, exploitabilityPct: 0.42, measurements: { solveMs: 30000 }, timeLimit: { seconds: 3600, mode: 'resource' } }] } };
  assert.deepEqual(V.stageRates(res), [[0, 'preflop', 'deals/s', '10,000', '2 s', '-'], [1, 'flop', 'deals/s', 'store hit (nothing trained)', '1 s', '-'], [2, 'river', 'iterations/s', '5.00', '30 s', '1 h 00 min (resource)']]);
  assert.deepEqual(V.stageRates({}), []);
  // a state the JOB trained just before the analyzer read it from the store is rated from that training (never "nothing trained")
  const KF = 'f'.repeat(64), rj = JSON.parse(JSON.stringify(res)); rj.linked.stages[1].measurements.store.key = KF;
  assert.deepEqual(V.stageRates(rj, [{ key: KF, how: 'trained', deals: 20000, ms: 4000, resumedFromStoredDeals: 0 }])[1], [1, 'flop', 'deals/s', '5,000 (trained in this job: 20,000 deals, trained)', '4 s', '-']);
  assert.deepEqual(V.stageRates(rj, [{ key: KF, how: 'resumed', deals: 40000, ms: 4000, resumedFromStoredDeals: 20000 }])[1][3], '5,000 (trained in this job: 20,000 deals, resumed)');
  assert.deepEqual(V.stageRates(rj, [{ key: KF, how: 'store-hit', deals: 20000 }])[1][3], 'store hit (nothing trained)');
  // the EV run judged
  const q2 = { coverage: { quality: { evTwoStage: { judged: 'second', decision: 'second-run' }, evRuns: [{ judged: false, samplesRequested: 2000, seed: 1 }, { judged: true, samplesRequested: 714856, seed: 7, policy: 'average' }] } } };
  assert.equal(V.evJudged(q2).judged, 'second'); assert.equal(V.evJudged(q2).text, 'EVs shown and judged: the independent SECOND EV run (714,856 samples, seed 7, policy average). The two runs are never pooled.');
  const qc = { coverage: { quality: { evTwoStage: { judged: 'first', decision: 'capped', neededSamples: 9000000 }, evRuns: [{ judged: true, samplesRequested: 2000, seed: 3 }] } } };
  assert.match(V.evJudged(qc).text, /the first EV run .*; the samples needed \(9,000,000\) are above the cap, so ev-ci95 stays FAIL\.$/);
  // a refusal carrying WITHHELD figures: the EVs are not "shown" as a recommendation
  const qw = Object.assign(JSON.parse(JSON.stringify(q2)), { source: { kind: 'none', detail: { withheld: { actions: [] } } } });
  assert.equal(V.evJudged(qw).withheld, true); assert.match(V.evJudged(qw).text, /^EVs WITHHELD \(the quality checks failed: no recommendation, shown labelled WITHHELD for inspection only\); judged: the independent SECOND EV run/);
  assert.doesNotMatch(V.evJudged(qw).text, /shown and judged/);
  assert.deepEqual(V.evJudged({ coverage: { quality: { evStatus: 'completed', evMethod: 'sampled' } } }), { available: false, judged: null, text: 'EVs: one EV run (as in 6.5), method sampled; that run is judged.' });
  // convergence summary: heads-up exploitability and value stability present / absent (NOT RUN with the reason)
  const cv = V.convergenceRows(res, { checks: [{ id: 'hu-exploitability', status: 'PASS', measured: 0.42, threshold: 1, unit: '% pot' }, { id: 'value-stability', status: 'FAIL', measured: 0.31, threshold: 0.1, unit: 'bb', detail: '3 seeds' }] });
  assert.deepEqual(cv[0], ['Heads-up exploitability (DCFR, within the solved tree)', 'PASS', '0.4200 % pot', '1.0000 % pot', 'gate', 'exploitability 0.42 % of the pot']);
  assert.deepEqual(cv[1], ['Value stability (>= 3 independent seeds)', 'FAIL', '0.3100 bb', '0.1000 bb', 'reported, never a gate', '3 seeds']);
  const cn = V.convergenceRows({}, null);
  assert.deepEqual(cn.map((x) => x[1]), ['NOT RUN', 'NOT RUN', 'NOT RUN', 'NOT RUN', 'NOT RUN', 'NOT RUN'], 'nothing measured is never shown as a pass');
  assert.match(cn[1][5], /NOT RUN by one analysis: tools\/stability-0370m66\.cjs runs several seeds/); assert.equal(cn[0][5], 'no heads-up DCFR stage in this result');
  // the result's own checks are used when the service gave none
  assert.equal(V.convergenceRows({ coverage: { quality: { checks: [{ id: 'ev-ci95', status: 'FAIL', measured: 1.001, threshold: 0.166, unit: 'bb' }] } } }, null)[2][1], 'FAIL');
  // approximate-abstracted keeps its label; other classes are explained
  assert.match(V.classText('approximate-abstracted'), /^approximate-abstracted \(ABSTRACTED heads-up tree: .*every mapping listed/);
  assert.match(V.classText('insufficiently-trained'), /^insufficiently-trained - ./); assert.equal(V.classText(null), '-');
  // explanation rows: class, refusals, warnings, failed / NOT RUN checks, extra; deduplicated; every row explained
  const ex = V.explanationRows({ resultClass: 'insufficiently-trained', errors: [{ code: 'insufficiently-trained', message: 'm' }], coverage: { warnings: [{ code: 'hu-time-limit', message: 'w' }, { code: 'hu-time-limit', message: 'w2' }], quality: { checks: [{ id: 'ev-ci95', status: 'FAIL' }, { id: 'visits', status: 'PASS' }] } } }, null, [{ code: 'busy', where: 'service' }]);
  assert.deepEqual(ex.head, V.EXPL_HEAD); assert.deepEqual(ex.rows.map((x) => [x[0], x[2]]), [['insufficiently-trained', 'result class'], ['insufficiently-trained', 'refusal / error'], ['hu-time-limit', 'warning'], ['ev-ci95', 'quality check FAIL'], ['busy', 'service']]);
  for (const r of ex.rows) { assert.equal(X.explain(r[0]).known, true, r[0]); assert.ok(r[3].length > 10 && r[4].length > 5, r[0]); }
  // validation problems are listed too (an unknown code is said to be unknown, never guessed)
  const exv = V.explanationRows({ validation: { ok: false, problems: [{ code: 'not-validated', message: 'm' }, { code: 'zz-shape', message: 'x' }] } }, null);
  assert.deepEqual(exv.rows.map((x) => [x[0], x[2]]), [['not-validated', 'validation problem'], ['zz-shape', 'validation problem']]);
  assert.equal(exv.rows[1][1], 'unknown code');
  // strategy database rows
  const K = 'ab'.repeat(32);
  assert.deepEqual(V.storeRows({ persistent: { entries: [{ key: K, deals: 20000, build: BA, actionStreams: 'shared', bytes: 1572864, origin: 'trained', lastUsed: '2026-12-16T00:00:00.000Z', inUse: false }] } }),
    [['abababababab...', '20,000', BA, 'shared', '1.5 MiB', 'trained', '2026-12-16T00:00:00.000Z', 'no']]);
  const sc = V.storeCompareRows({ a: { key: K, ok: true, stateSha256: 'c'.repeat(64), keyFields: { deals: 1000, engineBuild: BA }, origin: 'trained', reusableByActive: true }, b: { key: 'cd'.repeat(32), ok: false, code: 'cache-corrupt', keyFields: { deals: 2000, engineBuild: BA } } });
  assert.deepEqual(sc.rows.find((x) => x[0] === 'Key field deals'), ['Key field deals', '1000', '2000', 'differs']);
  assert.deepEqual(sc.rows.find((x) => x[0] === 'Key field engineBuild'), ['Key field engineBuild', BA, BA, 'same']);
  assert.deepEqual(sc.rows[2], ['Check when compared', 'present, SHA-256 checked', 'FAILED cache-corrupt', '']);
  // the panel's refusal text: status, code, message, meaning and what to do; an unknown code is said to be unknown
  assert.equal(U65.refusalText('Verify refused', 409, { code: 'busy', message: 'm' }), 'Verify refused (409 busy): m - ' + X.explain('busy').meaning + ' What you can do: ' + X.explain('busy').action);
  assert.equal(U65.refusalText('X', 500, { code: 'zz-no-such-code', message: 'm' }), 'X (500 zz-no-such-code): m - no plain-language explanation for this code');
  // nothing claims game-theory-optimal play; no accuracy percentage
  const all = JSON.stringify([V.HOW, e1, e3, cv, ex]); assert.doesNotMatch(all, /\bGTO\b|game[- ]theory[- ]optimal|accuracy \d/i);
});

test('M6.6 U report: active solver, EV run judged, measured rates, convergence summary, explanations; the HTML page stays offline', () => {
  const r = readJson(path.join(FI, 'workbench-result.json'));
  assert.equal(R.validate(r).ok, true);
  const eie = V.engineInEffect({ current: { engineId: 'eightmax-5.37-linux', how: 'selected' }, engines: [{ engineId: 'eightmax-5.37-linux', engineVersion: '5.37', build: 'e8192df0b53af998', status: 'supported' }] });
  const rep = REP.buildReport({ result: r, engineInEffect: eie, createdAt: '2026-12-16T00:00:00.000Z' });
  assert.equal(rep.version, 1, 'the report format version is unchanged (additive fields)'); assert.equal(rep.gtoClaim, false); assert.equal(rep.accuracyVerified, false);
  assert.deepEqual(rep.engineInEffect, eie); assert.equal(typeof rep.evJudged.text, 'string');
  assert.deepEqual(rep.convergenceSummary.head, [...V.CONV_HEAD]); assert.equal(rep.convergenceSummary.rows.length, 6); assert.deepEqual(rep.stageRates.head, [...V.RATE_HEAD]);
  assert.ok(rep.explanations.rows.length >= 1); assert.ok(rep.explanations.rows.every((x) => X.explain(x[0]).known), JSON.stringify(rep.explanations.rows.map((x) => x[0])));
  const html = REP.reportHtml(rep);
  for (const h of ['<h2>Active solver</h2>', '<h2>Convergence summary</h2>', '<h2>What the codes mean</h2>']) assert.ok(html.includes(h), h);
  assert.ok(html.includes('How it was chosen: ' + V.HOW.selected));
  const tags = html.match(/<[^>]*>/g) || [];
  assert.ok(!tags.some((t) => /^<\/?(script|link|img|iframe|object|embed|base|form|a)\b|\s(src|href|action|srcset)\s*=|https?:/i.test(t)) && !/url\(|@import/i.test(html), 'offline: no script, no external asset, no link');
  assert.doesNotMatch(html, /\[object Object\]|undefined|NaN/);
  // a refused result: its refusal code is explained in the report
  const ref = REP.buildReport({ result: readJson(path.join(FI, 'chart-refusal-2.5-result.json')) });
  const codes = ref.explanations.rows.map((x) => x[0]);
  for (const c of REP.limitations(readJson(path.join(FI, 'chart-refusal-2.5-result.json')), {}).refusals.map((x) => x.code)) assert.ok(codes.includes(c), c);
  // compare: the EV run judged, the EV policy and the abstracted tree are compared too
  const r2 = JSON.parse(JSON.stringify(r)); r2.coverage.quality = Object.assign({}, r2.coverage.quality || {}, { evPolicy: { used: 'average' } });
  assert.ok(REP.compareResults(r, r2, ['A', 'B']).differences.some((d) => d.what === 'EV policy'));
});

// ---------------------------------------------------------------------------------------------------- store endpoints (no engine runs)
test('M6.6 U strategy database endpoints: list, verify (corrupt state removed), export, import, compare, prune; refusals', { timeout: 120000 }, async () => {
  const base = tmp('m66-ui-db-');
  let active = engineObj(BA), is64 = false;
  const mgr = { config: {}, current: async () => (active ? { ok: true, engine: active } : { ok: false, code: 'engine-none-usable', message: 'none (test)' }), verify: async () => ({ ok: true, engine: active }) };
  const mk = (d) => J65.createJobs65({ root: ROOT, engineManager: mgr, workBase: path.join(base, 'work'), dataDir: path.join(base, d), maxLimits: { threads: 1, memMiB: 2048 }, busy64: () => is64 });
  const J = mk('data'), J2 = mk('data2'), post = (j, p, b) => j.handle(p, 'POST', b, new URLSearchParams(''));
  try {
    const st = J.store();
    const k1 = await putEntry(st, base, SPEC, 1000, engineObj(BA), 'state one');
    const k2 = await putEntry(st, base, SPEC, 2000, engineObj(BA), 'state two');
    const k3 = await putEntry(st, base, SPEC, 1000, engineObj(BB), 'state three');
    const k4 = await putEntry(st, base, SPEC_B8, 1000, engineObj(BA), 'state four');
    const list = await J.handle('store', 'GET', null, new URLSearchParams(''));
    assert.equal(list.status, 200); assert.deepEqual(list.body.persistent.entries.map((e) => e.key).sort(), [k1, k2, k3, k4].sort());
    assert.equal(V.storeRows(list.body).length, 4);
    // verify every entry, then one corrupted state: removed with its code (the store's own rule)
    let v = await post(J, 'store/verify', {}); assert.equal(v.status, 200); assert.equal(v.body.verify.checked, 4); assert.equal(v.body.verify.good.length, 4); assert.equal(v.body.verify.ok, true);
    fs.writeFileSync(path.join(st.dir, 'entries', k4, 'state.bin'), 'tampered');
    v = await post(J, 'store/verify', { keys: [k4] });
    assert.equal(v.status, 200); assert.equal(v.body.verify.ok, false); assert.deepEqual(v.body.verify.removed.map((x) => [x.key, x.code]), [[k4, SS.CODES.corrupt]]);
    assert.equal(X.explain(SS.CODES.corrupt).known, true);
    assert.equal(fs.existsSync(path.join(st.dir, 'entries', k4)), false);
    // export (every entry is verified first) into <data dir>/strategy-exports/NAME.emstore; the same name again is refused
    const ex = await post(J, 'store/export', { name: 'all-1', keys: [] });
    assert.equal(ex.status, 200, JSON.stringify(ex.body)); assert.equal(ex.body.export.entries.length, 3);
    assert.equal(ex.body.export.bundle, path.join(base, 'data', 'strategy-exports', 'all-1.emstore')); assert.ok(fs.statSync(ex.body.export.bundle).isDirectory());
    const again = await post(J, 'store/export', { name: 'all-1' }); assert.equal(again.status, 409); assert.equal(again.body.code, SS.CODES.bundleExists);
    // import into another store: the active engine (BA) cannot reuse BB -> skipped; with all -> imported; again -> existed
    let im = await post(J2, 'store/import', { bundle: ex.body.export.bundle });
    assert.equal(im.status, 200, JSON.stringify(im.body)); assert.deepEqual(im.body.import.imported.slice().sort(), [k1, k2].sort());
    assert.deepEqual(im.body.import.skipped.map((x) => [x.key, x.code, x.build]), [[k3, SS.CODES.incompatible, BB]]); assert.equal(im.body.import.engineJudged, 'stub-01');
    im = await post(J2, 'store/import', { bundle: ex.body.export.bundle, all: true });
    assert.deepEqual(im.body.import.imported, [k3]); assert.deepEqual(im.body.import.existed.slice().sort(), [k1, k2].sort());
    const l2 = await J2.handle('store', 'GET', null, new URLSearchParams(''));
    assert.deepEqual(l2.body.persistent.entries.map((e) => [e.key, e.origin]).sort(), [[k1, 'imported'], [k2, 'imported'], [k3, 'imported']].sort());
    // a damaged bundle is refused before anything is copied
    const bad = path.join(base, 'bad.emstore'); fs.cpSync(ex.body.export.bundle, bad, { recursive: true }); fs.writeFileSync(path.join(bad, 'entries', k1, 'state.bin'), 'x');
    const ib = await post(J2, 'store/import', { bundle: bad }); assert.equal(ib.status, 400); assert.equal(ib.body.code, SS.CODES.bundleInvalid); assert.ok(ib.body.problems.length >= 1);
    // compare two stored states (metadata; reusable by the active engine)
    const cmp = await post(J, 'store/compare', { a: k1, b: k3 });
    assert.equal(cmp.status, 200); const c = cmp.body.compare;
    assert.deepEqual(c.keyFieldsDiffering, ['engineBuild']); assert.equal(c.sameSpec, true); assert.equal(c.statesIdentical, false);
    assert.equal(c.a.reusableByActive, true); assert.equal(c.b.reusableByActive, false); assert.equal(c.activeEngine, 'stub-01');
    assert.deepEqual(V.storeCompareRows(c).rows.find((x) => x[0] === 'Key field engineBuild'), ['Key field engineBuild', BA, BB, 'differs']);
    // compare is a PEEK (store get readOnly): no lastUsed / LRU change, and a state failing its check is reported, never removed
    const lu = async () => Object.fromEntries((await J.handle('store', 'GET', null, new URLSearchParams(''))).body.persistent.entries.map((e) => [e.key, e.lastUsed]));
    const lu0 = await lu(); await new Promise((r) => setTimeout(r, 20));
    assert.equal((await post(J, 'store/compare', { a: k1, b: k2 })).status, 200); assert.deepEqual(await lu(), lu0, 'compare changes no lastUsed');
    const st2 = path.join(st.dir, 'entries', k2, 'state.bin'), keep2 = fs.readFileSync(st2); fs.writeFileSync(st2, 'tampered');
    const cbad = await post(J, 'store/compare', { a: k1, b: k2 }); assert.equal(cbad.status, 200);
    assert.equal(cbad.body.compare.b.ok, false); assert.equal(cbad.body.compare.b.code, SS.CODES.corrupt); assert.ok(fs.existsSync(st2), 'compare removes nothing');
    fs.writeFileSync(st2, keep2);
    const cmpMissing = await post(J, 'store/compare', { a: k1, b: k4 }); assert.equal(cmpMissing.status, 200); assert.equal(cmpMissing.body.compare.b.ok, false); assert.equal(cmpMissing.body.compare.b.code, SS.CODES.miss);
    // prune: incompatible with the active engine; by keys; by limits
    let pr = await post(J, 'store/prune', { incompatibleWithActive: true });
    assert.equal(pr.status, 200); assert.deepEqual(pr.body.prune.removed.map((x) => x.key), [k3]); assert.match(pr.body.prune.removed[0].reason, /^incompatible: build 536fa4e0000000bb is reusable by none of stub-01/);
    pr = await post(J, 'store/prune', { keys: [k1] }); assert.deepEqual(pr.body.prune.removed.map((x) => [x.key, x.reason]), [[k1, 'requested']]);
    pr = await post(J2, 'store/prune', { maxEntries: 1 }); assert.equal(pr.status, 200); assert.equal(pr.body.prune.removed.length, 2); assert.equal(pr.body.prune.entries, 1);
    // refusals: bad requests (400), method (405), an engine run active (409 busy), no active engine (409)
    for (const [p, b] of [['store/verify', { keys: ['xyz'] }], ['store/prune', {}], ['store/prune', { maxEntries: 0 }], ['store/prune', { incompatibleWithActive: 'yes' }], ['store/export', { name: '../up' }],
      ['store/export', { name: 'ok', keys: 'all' }], ['store/import', { bundle: 'relative.emstore' }], ['store/import', { bundle: path.join(base, 'x.zip') }], ['store/import', { bundle: bad, all: 1 }], ['store/compare', { a: k1 }]]) {
      const x = await post(J, p, b); assert.equal(x.status, 400, p + ' ' + JSON.stringify(b)); assert.equal(x.body.code, 'store-bad-request', p);
    }
    assert.equal((await J.handle('store/verify', 'GET', null, new URLSearchParams(''))).status, 405);
    is64 = true;
    for (const [p, b] of [['store/verify', {}], ['store/prune', { maxEntries: 5 }], ['store/export', { name: 'b2' }], ['store/import', { bundle: ex.body.export.bundle }]]) {
      const x = await post(J, p, b); assert.equal(x.status, 409, p); assert.equal(x.body.code, 'busy', p); assert.equal(X.explain('busy').known, true);
    }
    assert.equal((await post(J, 'store/compare', { a: k2, b: k2 })).status, 200, 'compare only reads: allowed while an engine run is active');
    is64 = false;
    // a store change makes the service busy while it runs: a second change (and a run, a probe) is refused meanwhile
    const p1 = post(J, 'store/verify', {}), p2 = post(J, 'store/prune', { maxEntries: 5 });
    const [r1, r2] = await Promise.all([p1, p2]);
    assert.equal(r1.status, 200); assert.equal(r2.status, 409); assert.equal(r2.body.code, 'busy'); assert.match(r2.body.message, /\(a strategy database verify\) is running/);
    assert.equal(J.busy(), false, 'not busy once the change has ended');
    active = null;
    const ne = await post(J, 'store/prune', { incompatibleWithActive: true }); assert.equal(ne.status, 409); assert.equal(ne.body.code, 'engine-none-usable');
    // no active engine: nothing can be judged reusable, so an import is refused unless 'import all' is asked for
    const ni = await post(J2, 'store/import', { bundle: ex.body.export.bundle }); assert.equal(ni.status, 409); assert.equal(ni.body.code, 'engine-none-usable');
    const na = await post(J2, 'store/import', { bundle: ex.body.export.bundle, all: true }); assert.equal(na.status, 200); assert.equal(na.body.import.engineJudged, null, 'no active engine, import all: nothing is judged');
    // nothing is answered for an unknown store path
    assert.equal(await J.handle('store/unknown', 'POST', {}, new URLSearchParams('')), null);
  } finally { J.close(); J2.close(); rm(base); }
});

// ---------------------------------------------------------------------------------------------------- the analyzer's heads-up progress detail
test('M6.6 U linked analyzer: the progress event hu-solve carries the solve limit and the time model (the panel ETA)', { skip: NO_SH, timeout: 120000 }, async () => {
  const program = path.join(FAKES, 'fake-hu-time.sh');
  const base = tmp('m66-ui-hu-'), data = path.join(base, 'data'), work = path.join(base, 'work'); fs.mkdirSync(data); fs.mkdirSync(work);
  const m = EM.createManager({ root: ROOT, dataDir: data, workBase: work, env: { EIGHTMAX_M65_MWCLI: program, EIGHTMAX_M65_MWCLI_SHA256: shaFile(program) }, buildIdTimeoutMs: 8000, capabilitiesTimeoutMs: 8000, childEnv: {} });
  try {
    const events = [];
    const r = await L.analyzeLinked(record('bb-vs-co-2.5'), 12, { budgets: { preflop: 20000, flop: 20000, turn: 20000, river: 20000 }, limits: { threads: 2, memMiB: 2048, evSamples: 2000, timeoutMs: 7200000 },
      rootStreet: 'river', rootRanges: 'uniform', hu: { maxIter: 200, targetPct: 0.5 }, onProgress: (p) => events.push(p) }, { engineManager: m, root: ROOT, workBase: work });
    assert.equal(r.resultClass, 'approximate', JSON.stringify(r.errors));
    const st = r.linked.stages.find((s) => s.route === 'hu-dcfr');
    const withHu = events.filter((p) => p.stage === 'hu-solve' && p.detail && p.detail.hu);
    assert.equal(withHu.length, 1, 'one event with the limit, right before the solve');
    const h = withHu[0].detail.hu;
    assert.equal(h.stage, st.index); assert.equal(h.street, st.street); assert.equal(h.maxIter, 200); assert.equal(h.targetPct, 0.5); assert.equal(h.threads, 2);
    assert.equal(h.mode, st.timeLimit.mode); assert.equal(h.limitSeconds, st.timeLimit.seconds); assert.equal(h.appliedSeconds * 1000, st.measurements.timeLimitApplied.timeoutMs);
    assert.ok(fin(h.floorSeconds) && fin(h.ceilingSeconds) && fin(h.safety));
    assert.ok(h.predictedSeconds === null || fin(h.predictedSeconds)); assert.ok(typeof h.basis === 'string' && h.basis.length);
    // the same detail as a job view gives the panel's rows (time-model estimate, resource-aware limit)
    const eta = V.progressEta({ state: 'running', phase: 'hu-solve', progress: { stage: 'hu-solve', hu: Object.assign({}, h, { elapsedMs: 0 }) } });
    assert.equal(eta.rows.length, 3); assert.match(eta.rows[2][0], /resource-aware/);
    if (fin(h.predictedSeconds)) assert.equal(eta.etaSeconds, h.predictedSeconds); else assert.equal(eta.etaSeconds, null);
    // the other progress events carry no detail (unchanged)
    assert.ok(events.filter((p) => p.stage !== 'hu-solve').every((p) => p.detail === undefined));
  } finally { rm(base); }
});

// ---------------------------------------------------------------------------------------------------- browser
/** A temporary application root (solvers/<id>/mwcli + manifest, TRUSTED-ENGINES.json), a data dir and a work dir (as the 6.5 test). */
async function world(engines) {
  const base = tmp('m66-ui-'), root = path.join(base, 'app'), data = path.join(base, 'data'), work = path.join(base, 'work');
  fs.mkdirSync(path.join(root, 'solvers'), { recursive: true }); fs.mkdirSync(data); fs.mkdirSync(work);
  const items = [];
  for (const e of engines) {
    const folder = path.join(root, 'solvers', e.id); fs.mkdirSync(folder); fs.copyFileSync(e.program, path.join(folder, 'mwcli')); fs.chmodSync(path.join(folder, 'mwcli'), 0o755);
    const r = await MF.makeManifest(folder, Object.assign({ engineId: e.id, engineVersion: e.version, program: 'mwcli', platform: HOST, source: { kind: 'test: package U 6.6 world' } }, e.manifest || {}));
    assert.equal(r.ok, true, JSON.stringify(r));
    fs.writeFileSync(path.join(folder, EM.MANIFEST_FILE), r.text);
    items.push({ manifest: path.join(folder, EM.MANIFEST_FILE), status: e.status });
  }
  const t = await TE.makeTrust(items); assert.equal(t.ok, true, JSON.stringify(t));
  fs.writeFileSync(path.join(root, 'solvers', 'TRUSTED-ENGINES.json'), t.text);
  const manager = EM.createManager({ root, dataDir: data, env: {}, buildIdTimeoutMs: 8000, capabilitiesTimeoutMs: 8000 });
  return { base, root, data, work, manager, done: () => rm(base) };
}
async function service(w) {
  const svc = S.createService65({ port: 0, root: ROOT, engineManager: w.manager, analyzerConfig: { workBase: w.work }, maxLimits: { threads: 2, memMiB: 2048 } });
  const st = await svc.start(); assert.equal(st.ok, true, JSON.stringify(st)); assert.equal(new URL(st.url).hostname, '127.0.0.1');
  return { svc, st };
}
async function launch(st) {
  const browser = await chromium.launch(), context = await browser.newContext({ acceptDownloads: true, viewport: VIEW, deviceScaleFactor: DSF }), page = await context.newPage();
  const errors = [], requests = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); page.on('dialog', (d) => d.accept());
  page.on('request', (r) => requests.push(r.url()));
  await page.route(/^https?:\/\//, (route) => (new URL(route.request().url()).host === '127.0.0.1:' + st.port ? route.continue() : route.abort()));
  await page.goto(st.url); await page.click('#sa-nav');
  await page.waitForFunction(() => { const c = document.getElementById('sa-connection'); return c && c.dataset.state === 'service-connected'; }, null, { timeout: 30000 });
  await page.waitForFunction(() => document.getElementById('sa65-note').dataset.state === 'engines' && document.querySelector('#sa65-engine-table'), null, { timeout: 30000 });
  return { browser, context, page, errors, requests };
}
/** The 6.5 layout rules (tests/solver-analysis-ui-0370m65.test.cjs), applied to the whole section 7 including the 6.6 parts. */
async function layoutProblems(page) {
  return page.evaluate(() => {
    const out = [], se = document.scrollingElement;
    if (se.scrollWidth > se.clientWidth + 1) out.push('horizontal scroll: ' + se.scrollWidth + ' > ' + se.clientWidth);
    for (const n of document.querySelectorAll('#sa-panel button, #sa-panel select, #sa-panel input:not([type=file]), #sa-panel summary')) {
      const b = n.getBoundingClientRect(); if (!b.width && !b.height) continue;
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
/** A screenshot of the given part of the page (after the layout rules). meta: {shots: the list of THIS test's evidence file, test,
 *  engine, mask: [[local path, label]]}. Every text node and input value that contains a mask path shows its label while the picture is
 *  taken (committed evidence carries no local absolute path), and the page text is restored afterwards; the count is recorded. */
async function shot(page, name, selectors, meta) {
  assert.deepEqual(await layoutProblems(page), [], name + ': layout');
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  const f = path.join(SHOTS, name + '.png'), sels = [].concat(selectors), mask = meta.mask.filter((m) => m[0]).sort((a, b) => b[0].length - a[0].length);
  const masked = await page.evaluate((list) => {
    const undo = (window.__m66Unmask = []); let n = 0;
    const rep = (t) => { let o = t; for (const [m, label] of list) o = o.split(m).join(label); return o; };
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode(); t; t = w.nextNode()) { const v = rep(t.nodeValue); if (v !== t.nodeValue) { undo.push([t, 'nodeValue', t.nodeValue]); t.nodeValue = v; n++; } }
    for (const i of document.querySelectorAll('input, textarea')) { const v = rep(i.value); if (v !== i.value) { undo.push([i, 'value', i.value]); i.value = v; n++; } }
    return n;
  }, mask);
  try {
    const box = await page.evaluate((list) => { let top = Infinity, bottom = -Infinity; for (const s of list) { const n = document.querySelector(s); const b = n.getBoundingClientRect(); top = Math.min(top, b.top + window.scrollY); bottom = Math.max(bottom, b.bottom + window.scrollY); } return { top, bottom }; }, sels);
    const left = await page.evaluate((list) => { const t = document.body.innerText + ' ' + [...document.querySelectorAll('input, textarea')].map((i) => i.value).join(' '); return list.map((m) => m[0]).filter((m) => t.includes(m)); }, mask);
    assert.deepEqual(left, [], name + ': no local path is left on the page while the picture is taken');
    const clip = { x: 0, y: Math.max(0, box.top - 8), width: VIEW.width, height: Math.min(box.bottom - box.top + 16, VIEW.height) };
    await page.screenshot({ path: f, clip, fullPage: true });
  } finally { await page.evaluate(() => { for (const [o, k, v] of (window.__m66Unmask || []).reverse()) o[k] = v; window.__m66Unmask = []; }); }
  const bytes = fs.statSync(f).size; assert.ok(bytes < 2 * 1024 * 1024, name + '.png is ' + bytes + ' bytes (< 2 MB)');
  const png = fs.readFileSync(f);
  meta.shots.push({ file: name + '.png', test: meta.test, engine: meta.engine, bytes, width: png.readUInt32BE(16), height: png.readUInt32BE(20), sha256: sha(png),
    localPathsMasked: masked, maskNote: masked ? masked + ' text(s) or field(s) showed a local folder (temporary folder of the test: <tmp>, the Workbench tree: <workbench>, the home folder: <home>); replaced in the picture only' : 'nothing to mask' });
}
const MASK = (w, dir) => [[w.base, '<tmp>'], [dir, '<tmp>'], [ROOT, '<workbench>'], [os.tmpdir() + path.sep, '<tmp>/'], [os.homedir() + path.sep, '<home>/']];
/** The evidence file of one browser test: written in finally; outcome is PASS only when set after the test's last assertion. */
const writeEvidence = (file, ev) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); fs.writeFileSync(path.join(SHOTS, file), JSON.stringify(ev, null, 1) + '\n'); } };
async function waitText(page, sel, re, ms) {
  try { await page.waitForFunction(([s, src]) => { const n = document.querySelector(s); return n && new RegExp(src).test(n.textContent); }, [sel, re.source], { timeout: ms || 60000 }); }
  catch (e) { throw new Error(e.message + ' - ' + sel + ' shows: ' + JSON.stringify(await page.evaluate((s) => { const n = document.querySelector(s); return n ? n.textContent.slice(0, 600) : null; }, sel)) + '; status: ' + JSON.stringify(await page.evaluate(() => (document.getElementById('sa65-status') || {}).textContent))); }
}
const viewOf = (page) => page.evaluate(() => window.solverAnalysisPanel65.state.view);
async function waitRunState(page, re, ms) { await page.waitForFunction((src) => { const v = window.solverAnalysisPanel65 && window.solverAnalysisPanel65.state.view; return v && new RegExp(src).test(v.state) && (v.state === 'running' || v.state === 'paused' || !!v.finishedAt); }, re.source, { timeout: ms || 300000 }); }
async function runAndWait(page, button, re, ms) {
  const prev = await page.evaluate(() => { const v = window.solverAnalysisPanel65.state.view; return v ? v.id : null; });
  await page.click(button);
  await page.waitForFunction(([p, src]) => { const v = window.solverAnalysisPanel65.state.view; return v && v.id !== p && v.state && new RegExp(src).test(v.state) && (v.state === 'running' || v.state === 'paused' || !!v.finishedAt || !!v.result); }, [prev, re.source], { timeout: ms || 300000 });
  return viewOf(page);
}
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
  for (const s of ['preflop', 'flop', 'turn', 'river']) if (o.budgets && o.budgets[s] !== undefined) await page.fill('#sa65-b-' + s, String(o.budgets[s]));
  for (const [id, v] of [['#sa65-threads', o.threads], ['#sa65-mem', o.memMiB], ['#sa65-timeout', o.timeoutS], ['#sa65-ev', o.evSamples], ['#sa65-chunk', o.chunkDeals]]) if (v !== undefined) await page.fill(id, String(v));
  if (o.store) await page.selectOption('#sa65-store', o.store);
}
/** The strategy database page: load, verify, export, import, compare, prune - through the panel. */
async function databaseSteps(page, w, n, incompatible) {
  const nk = incompatible || 0;
  await page.click('#sa66-db-refresh'); await page.waitForSelector('#sa66-db-table');
  assert.equal((await page.$$('#sa66-db-table tr')).length, n + 1, 'one row per stored state');
  await page.click('#sa66-db-verify'); await waitText(page, '#sa66-db-result', new RegExp('^Verified ' + n + ' state\\(s\\): ' + n + ' intact, 0 removed'));
  await page.fill('#sa66-db-name', 'ui-export'); await page.click('#sa66-db-export');
  await waitText(page, '#sa66-db-result', new RegExp('^Exported ' + n + ' state\\(s\\) to '));
  const bundle = path.join(w.data, 'strategy-exports', 'ui-export.emstore'); assert.ok(fs.existsSync(path.join(bundle, 'MANIFEST.json')));
  await page.fill('#sa66-db-bundle', bundle); await page.click('#sa66-db-import');
  // the states the active engine cannot reuse are skipped unless 'import all' is ticked
  await waitText(page, '#sa66-db-result', new RegExp('^Imported 0 state\\(s\\); ' + (n - nk) + ' were present already; ' + nk + ' skipped' + (nk ? ' \\(the active engine [a-z0-9.-]+ cannot reuse them\\)' : '')));
  if (nk) { await page.check('#sa66-db-all'); await page.click('#sa66-db-import'); await waitText(page, '#sa66-db-result', new RegExp('^Imported 0 state\\(s\\); ' + n + ' were present already; 0 skipped')); await page.uncheck('#sa66-db-all'); }
  await page.fill('#sa66-db-name', 'ui-export'); await page.click('#sa66-db-export');
  await waitText(page, '#sa66-db-result', /^Export refused \(409 bundle-exists\): .* - .* What you can do: /);
  await page.fill('#sa66-db-bundle', 'not-absolute.emstore'); await page.click('#sa66-db-import');
  await waitText(page, '#sa66-db-result', /^Import refused \(400 store-bad-request\): /);
  return bundle;
}

test('M6.6 U browser (3840 x 2160 at 125 %, stub engine): active solver, strategy database page, explanations and convergence summary of a result', { skip: NO_BROWSER, timeout: 300000 }, async () => {
  const w = await world([{ id: 'eightmax-5.36-stub', program: path.join(FAKES, 'fake-536.sh'), version: '5.36', status: 'supported' }]);
  const { svc, st } = await service(w), dir = tmp('m66-ui-files-');
  const store = SS.createStore({ dir: path.join(w.data, SS.STORE_DIR_NAME) });
  await putEntry(store, w.base, SPEC, 1000, engineObj(BA), 'state one'); await putEntry(store, w.base, SPEC, 2000, engineObj(BA), 'state two'); await putEntry(store, w.base, SPEC, 1000, engineObj(BB), 'state three');
  const s = await launch(st), page = s.page;
  const STUB = 'STUB engine tests/fixtures/m65/fake-engines/fake-536.sh (eightmax-5.36-stub, build ' + BA + '; synthetic store entries; no real solving)';
  const ev = { format: 'eightmax-workbench-ui-evidence', version: 2, package: 'U (0.37.0 Milestone 6.6)', test: 'tests/solver-analysis-ui-0370m66.test.cjs',
    testName: 'M6.6 U browser (stub engine)', engineKind: 'stub', engine: { id: 'eightmax-5.36-stub', program: 'tests/fixtures/m65/fake-engines/fake-536.sh', build: BA, real: false },
    viewport: VIEW, deviceScaleFactor: DSF, physical: { width: 3840, height: 2160 }, outcome: 'FAIL (the test did not reach its last assertion)', shots: [], gtoClaim: false, accuracyVerified: false };
  const meta = { shots: ev.shots, test: ev.testName, engine: STUB, mask: MASK(w, dir) };
  try {
    assert.equal(await page.textContent('#sa66-active-how'), 'Active solver: eightmax-5.36-stub - EightMax 5.36, build ' + BA + ' (supported). How it was chosen: ' + V.HOW.default + '.');
    await databaseSteps(page, w, 3, 1);
    // compare two states; prune the states the active engine cannot reuse (confirmed); remove one entry (confirmed)
    const keys = await page.$$eval('#sa66-db-a option', (o) => o.map((x) => x.value).filter(Boolean)); assert.equal(keys.length, 3);
    await page.selectOption('#sa66-db-a', keys[0]); await page.selectOption('#sa66-db-b', keys[1]); await page.click('#sa66-db-compare');
    await waitText(page, '#sa66-db-result', /^Stored states compared: different states; same spec: yes; key fields that differ: /);
    assert.match(await page.textContent('#sa66-db-compare-table'), /Key field engineBuild/); assert.match(await page.textContent('#sa66-db-compare-table'), /Reusable by the active engine/);
    await shot(page, '01-active-solver-strategy-database', ['#sa65-s-engines', '#sa66-s-database'], meta);
    await page.check('#sa66-db-incompat'); await page.click('#sa66-db-prune');
    await waitText(page, '#sa66-db-result', /^Pruned: 1 state\(s\) removed, 0 skipped; 2 state\(s\) left/);
    assert.match(await page.textContent('#sa66-db-details'), /removed [0-9a-f]{12}\.\.\.: incompatible: build 536fa4e0000000bb is reusable by none of eightmax-5\.36-stub/);
    await page.uncheck('#sa66-db-incompat'); await page.waitForSelector('#sa66-db-table');
    await page.selectOption('#sa66-db-entry', (await page.$$eval('#sa66-db-entry option', (o) => o.map((x) => x.value).filter(Boolean)))[0]); await page.click('#sa66-db-remove');
    await waitText(page, '#sa66-db-result', /^Pruned: 1 state\(s\) removed, 0 skipped; 1 state\(s\) left/);
    // R-W1 fix pass (review MINOR-7): dbPrune writes the result text BEFORE dbRefresh redraws the table, so wait for the redraw (at most
    // the page's default timeout); the expected count is unchanged and still asserted
    await page.waitForFunction(() => document.querySelectorAll('#sa66-db-table tr').length === 2).catch(() => {});
    assert.equal((await page.$$('#sa66-db-table tr')).length, 2);
    assert.deepEqual(await layoutProblems(page), [], 'database page after prune');
    // the intentional refusals above (export of an existing name: 409; a relative bundle path: 400) are the only failed requests
    assert.deepEqual(s.errors.filter((x) => !/^Failed to load resource: the server responded with a status of (409|400) /.test(x)), []); s.errors.length = 0;
    // a result imported from a file (6.4 section 6) shown in section 7: class, explanations, convergence summary (nothing measured: NOT RUN)
    const showFile = async (f) => {
      await page.evaluate(() => { document.getElementById('sa-status').textContent = ''; });
      await page.setInputFiles('#sa-result-file', f); await waitText(page, '#sa-status', new RegExp('Imported ' + path.basename(f).replace(/\./g, '\\.')));
      await page.click('#sa65-store-refresh'); await page.waitForTimeout(300);
      const val = await page.$$eval('#sa65-cmp-a option', (o, name) => o.filter((x) => x.value.startsWith('entry:')).map((x) => x.value).pop(), path.basename(f));
      await page.selectOption('#sa65-cmp-a', val); await page.click('#sa65-show-a');
      await waitText(page, '#sa65-source', /^Strategy source: /);
    };
    const refusal = path.join(FI, 'chart-refusal-2.5-result.json'), code = readJson(refusal).errors[0].code;
    await showFile(refusal); assert.equal(await page.getAttribute('#sa65-source', 'data-kind'), 'none');
    await waitText(page, '#sa66-explain', new RegExp(code));
    const et = await page.textContent('#sa66-explain'); assert.ok(et.includes(code + X.explain(code).kindText + 'refusal / error' + X.explain(code).meaning), et.slice(0, 400));
    await showFile(path.join(FI, 'workbench-result.json'));
    await waitText(page, '#sa66-convergence-summary', /Value stability \(>= 3 independent seeds\)NOT RUN/);
    assert.equal(await page.getAttribute('#sa65-source', 'data-kind'), 'imported', 'the second file is shown (a native result imported from a file)');
    await shot(page, '02-result-explanations-convergence', ['#sa66-convergence-summary', '#sa66-explain'], meta);
    assert.deepEqual(s.errors, []);
    assert.deepEqual(s.requests.filter((u) => /^https?:/.test(u)).map((u) => new URL(u)).filter((x) => !(x.host === '127.0.0.1:' + st.port && (x.pathname === '/' || x.pathname === '/favicon.ico' || x.pathname.startsWith('/api/analysis/')))), [], 'the panel asks only the service');
    ev.outcome = 'PASS';   // set after the last assertion of this test only
  } finally { await s.browser.close(); await svc.stop(); w.done(); rm(dir); writeEvidence('ui-stub-0370m66.json', ev); }
});

test('M6.6 U browser with the REAL 5.37 engine (3840 x 2160 at 125 %): training ETA, pause / resume / cancel, linked result with EV judged, rates, convergence, explanations; database; report', { skip: NO_REAL, timeout: 1500000 }, async () => {
  const w = await world([{ id: 'eightmax-5.37-linux', program: MW37, version: '5.37', status: 'supported' }]);
  const { svc, st } = await service(w), dir = tmp('m66-ui-files-');
  const s = await launch(st), page = s.page;
  const v37 = await w.manager.verify('eightmax-5.37-linux'); assert.equal(v37.ok, true, JSON.stringify(v37));
  const ev = { format: 'eightmax-workbench-ui-evidence', version: 2, package: 'U (0.37.0 Milestone 6.6)', test: 'tests/solver-analysis-ui-0370m66.test.cjs',
    testName: 'M6.6 U browser with the REAL 5.37 engine', engineKind: 'real', viewport: VIEW, deviceScaleFactor: DSF, physical: { width: 3840, height: 2160 },
    engine: { id: 'eightmax-5.37-linux', real: true, version: v37.engine.capabilities.version, build: v37.engine.capabilities.build, programSha256: shaFile(MW37),
      em537SourceCommit: process.env.EIGHTMAX_M66_EM537_SOURCE_COMMIT || null, em537EvidenceCommit: process.env.EIGHTMAX_M66_EM537_EVIDENCE_COMMIT || null,
      commitNote: process.env.EIGHTMAX_M66_EM537_SOURCE_COMMIT ? 'given by the runner (EIGHTMAX_M66_EM537_SOURCE_COMMIT / _EVIDENCE_COMMIT); the build id and program SHA-256 above are measured' : 'not given by the runner' },
    threadsMax: 2, memMiBMax: 2048, outcome: 'FAIL (the test did not reach its last assertion)', runs: [], shots: [], gtoClaim: false, accuracyVerified: false };
  const meta = { shots: ev.shots, test: ev.testName, engine: 'REAL Linux 5.37 mwcli, build ' + ev.engine.build, mask: MASK(w, dir) };
  try {
    assert.match(await page.textContent('#sa66-active-how'), /^Active solver: eightmax-5\.37-linux - EightMax 5\.37, build [0-9a-f]{16} \(supported\)\. How it was chosen: the default/);
    // a preflop-rooted training of 400,000 deals in chunks of 20,000: the measured speed and the ETA while it trains; pause, resume, cancel
    const rec25 = RH.parseJsonl(fs.readFileSync(H25, 'utf8')).records[0];
    await loadHands(page, [rec25, record('first-in-CO')], dir, 'hands');
    await choose(page, rec25, 7);
    await setRun(page, { mode: 'preflop-rooted', budgets: { preflop: 400000 }, threads: 2, memMiB: 2048, timeoutS: 900, evSamples: 2000, chunkDeals: 20000, store: 'scratch' });
    await page.click('#sa65-run');
    await page.waitForFunction(() => { const t = document.getElementById('sa66-eta'); return t && t.dataset.eta !== ''; }, null, { timeout: 120000 });
    let v = await viewOf(page);
    const eta = await page.textContent('#sa66-eta');
    assert.match(eta, /Training speed \(measured\)[\d,]+ deals\/s/); assert.match(eta, /Time left for this training \(estimate\)about .* deals left at the measured speed/);
    ev.runs.push({ what: 'preflop-rooted 400,000 deals, chunks of 20,000, threads 2 (ETA shown while training)', etaRowsShown: eta.length > 0, dealsPerSecondShown: v.progress.run ? v.progress.run.dealsPerSecond : null });
    await shot(page, '03-progress-eta', ['#sa65-s-progress'], meta);
    await page.click('#sa65-pause'); await waitRunState(page, /^paused$/);
    v = await viewOf(page); assert.equal(v.state, 'paused'); assert.equal(await page.isDisabled('#sa65-resume'), false);
    await page.click('#sa65-resume'); await waitRunState(page, /^running$/);
    await page.waitForFunction(() => { const v = window.solverAnalysisPanel65.state.view; return v && v.state === 'running' && v.sessions >= 2 || (v && v.progress && v.progress.sessions >= 2); }, null, { timeout: 60000 });
    await page.click('#sa65-cancel'); await waitRunState(page, /^cancelled$/);
    v = await viewOf(page); assert.equal(v.state, 'cancelled'); assert.ok(v.progress.dealsCompleted < 400000);
    // a linked flop decision (first-in-CO action 8), 20,000 deals per stage, persistent store: the EV run judged, rates, convergence, explanations
    await choose(page, record('first-in-CO'), 8);
    await setRun(page, { mode: 'linked-postflop', budgets: { preflop: 20000, flop: 20000, turn: 20000, river: 20000 }, evSamples: 200000, chunkDeals: 10000, store: 'persistent' });
    v = await runAndWait(page, '#sa65-run', /^(done|failed)$/, 900000);
    assert.equal(v.state, 'done', JSON.stringify(v.error)); assert.ok(v.result, 'a result');
    ev.runs.push({ what: 'linked flop (first-in-CO action 8), 20,000 deals per stage, EV samples 200,000, threads 2, 5.37', ms: v.progress.elapsedMs, peakRssMiB: v.progress.peakRssMiB, threadsUsed: v.progress.threadsUsed,
      resultClass: v.result.resultClass, evJudged: V.evJudged(v.result).judged, stageRates: V.stageRates(v.result, v.trainings), trainings: v.trainings.map((x) => x.how) });
    await page.waitForSelector('#sa66-convergence-summary');
    assert.equal(await page.textContent('#sa66-ev-judged'), V.evJudged(v.result).text);
    const rt = await page.textContent('#sa66-rates'); assert.deepEqual(v.trainings.map((x) => x.how), ['trained', 'trained'], 'a new persistent store: both stages trained in this job');
    assert.match(rt, /0preflopdeals\/s[\d,]+ \(trained in this job: 20,000 deals, trained\)/); assert.match(rt, /1flopdeals\/s[\d,]+ \(trained in this job: 20,000 deals, trained\)/);
    assert.match(await page.textContent('#sa66-convergence-summary'), /Value stability \(>= 3 independent seeds\)NOT RUN/);
    if (V.explanationRows(v.result, v.convergence).rows.length) await page.waitForSelector('#sa66-explain');
    await shot(page, '04-result-ev-judged-rates-convergence', ['#sa66-ev-judged', '#sa66-explain'], meta);
    // the strategy database holds the two trained states
    const n = (await (await fetch(st.url + 'api/analysis/store', { headers: { 'X-EightMax-Analysis': st.token } })).json()).persistent.entries.length;
    assert.equal(n, 2); await databaseSteps(page, w, n);
    // the offline report carries the new sections
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#sa65-export-html')]);
    const html = fs.readFileSync(await dl.path(), 'utf8');
    for (const h of ['<h2>Active solver</h2>', '<h2>Measured speed per stage</h2>', '<h2>Convergence summary</h2>']) assert.ok(html.includes(h), h);
    assert.ok(html.includes('How it was chosen: ' + V.HOW.default));
    // the intentional refusals of the database steps (409 bundle-exists, 400 relative bundle path) are the only failed requests
    assert.deepEqual(s.errors.filter((x) => !/^Failed to load resource: the server responded with a status of (409|400) /.test(x)), []);
    ev.outcome = 'PASS';   // set after the last assertion of this test only
  } finally {
    await s.browser.close(); await svc.stop(); w.done(); rm(dir); writeEvidence('ui-run-0370m66.json', ev);
  }
});
