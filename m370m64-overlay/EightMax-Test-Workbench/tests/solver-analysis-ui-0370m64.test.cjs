'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.4: the "Solver analysis" section of the dashboard (src/solver-analysis-ui.js).
//  - helpers (no browser): the in-browser verification of a saved result agrees with analysis/analyzer.cjs verifyResult on every
//    committed example; tampered results are rejected with the failing check; bad lines of a hands file are reported per line;
//    the section's source names no simulator, input or desktop-host module;
//  - START.html as a file (Playwright): the section opens offline ("offline files only"), imports the first-integration hand, shows
//    the BB decision (pot 4.8 BB, to call 1.5 BB, raise 4.0 - 24.9 BB), imports the committed results (native calculation,
//    precomputed strategy, chart refusal) and shows source, frequencies, EVs and reasons, reports unsupported spots with their code,
//    rejects tampered results without showing their numbers, exports a result and the loaded hands and re-imports them; no request
//    leaves the page and nothing is stored;
//  - START.html served by analysis/service.cjs (fake solver program): an analysis is requested from the section and finishes, a
//    second one (a solver that hangs in training) is cancelled from the section; with EIGHTMAX_M64_MWCLI (the pinned Linux mwcli) a
//    small native calculation runs from the section and another one is cancelled.
// Without Playwright the browser tests are reported as SKIPPED (never as passed).
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto'), url = require('url');
let chromium = null; try { ({ chromium } = require('playwright')); } catch (e) { /* not installed */ }
const ROOT = path.join(__dirname, '..');
const U = require('../src/solver-analysis-ui.js'), RH = require('../src/recorded-hand.js'), R = require('../src/solver-analysis-result.js');
const HANDS = path.join(ROOT, 'examples', 'solver-analysis', 'hands'), FI = path.join(ROOT, 'examples', 'solver-analysis', 'first-integration');
const H25 = path.join(HANDS, 'first-integration-bb-vs-co-open-2.5.jsonl'), H20 = path.join(HANDS, 'first-integration-bb-vs-co-open-2.0.jsonl');
const EXAMPLES = ['workbench-result.json', 'precomputed-2.0-result.json', 'chart-refusal-2.5-result.json', 'approximation-2.5-result.json'];
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const rm = (d) => fs.rmSync(d, { recursive: true, force: true });
const skip = chromium && fs.existsSync(path.join(ROOT, 'START.html')) ? false : 'needs Playwright and START.html';
const FAKE = path.join(__dirname, 'fixtures', 'm64-fake-mwcli.cjs');
const MW = process.env.EIGHTMAX_M64_MWCLI ? path.resolve(process.env.EIGHTMAX_M64_MWCLI) : null;
let REAL = false;
try { REAL = !!(MW && fs.existsSync(MW) && sha(fs.readFileSync(MW)) === require('../analysis/solver-identity.cjs').PINNED.linuxMwcli.sha256); } catch (e) { REAL = false; }

// tampered copies of the committed native result: each must be rejected by the named check
function tampered() {
  const base = readJson(path.join(FI, 'workbench-result.json')), copy = () => JSON.parse(JSON.stringify(base));
  const t = {};
  t.pot = copy(); t.pot.input.decisionPoint.potBB = 4.9;
  t.record = copy(); t.record.input.record.source.policy += ' (edited)';   // still a valid record, but not the one the result names
  t.freq = copy(); t.freq.actions[2].frequency += 0.05;
  t.gto = copy(); t.gto.gtoClaim = true;
  t.size = copy(); Object.assign(t.size.actions[2], { id: 'raise:350', toChips: 350, toBB: 3.5 });
  t.spec = copy(); t.spec.reproducibility.specSha256 = '0'.repeat(64);
  return t;
}
const FAILS = { pot: /decision point re-reconstructed/, record: /record SHA-256/, freq: /result format and honesty/, gto: /result format and honesty/, size: /every action legal/, spec: /spec SHA-256 re-derived/ };

test('helpers: the browser verification agrees with the Node analyzer on the committed examples; tampered results rejected; bad lines reported per line', async () => {
  const A = require('../analysis/analyzer.cjs');
  const an = A.createAnalyzer({ root: ROOT, cache: false, env: {}, platform: 'linux' });
  try {
    for (const f of EXAMPLES) {
      const r = readJson(path.join(FI, f)), v = U.verifyResult(r), n = await an.verifyResult(r, {});
      assert.equal(n.ok, true, f + ' (Node analyzer)'); assert.equal(v.ok, true, f + ': ' + JSON.stringify(v.checks.filter((c) => !c.ok)));
      // three verdicts: what has frequencies and EVs is at most 'structure-verified' in a browser (the numbers need the Node tools)
      assert.equal(v.verdict, r.source.kind === 'none' ? 'verified' : 'structure-verified', f); assert.equal(v.numbersVerified, r.source.kind === 'none' ? null : false, f);
      assert.equal(n.verdict, r.source.kind === 'native-calculation' ? 'structure-verified' : 'verified', f + ' (Node: a chart lookup is repeated bit for bit, a native result needs --recompute)');
      assert.ok(v.checks.filter((c) => !c.notCheckable).length >= 7, f);
      if (r.source.kind !== 'none') assert.ok(v.checks.some((c) => c.ok && !c.notCheckable && /EV bits recorded/.test(c.name)), f);
      assert.equal(v.recordMatches, true); assert.deepEqual(v.mismatches, []);
      // what the browser cannot check is named, never counted as passed
      const nc = v.checks.filter((c) => c.notCheckable).map((c) => c.name);
      if (r.source.kind === 'native-calculation') assert.deepEqual(nc, ['engine output recomputed (state, node output, EV bits)']);
      else assert.deepEqual(nc, ['chart lookup repeated']);
    }
    const t = tampered();
    for (const [k, r] of Object.entries(t)) {
      const v = U.verifyResult(r), n = await an.verifyResult(r, {});
      assert.equal(v.ok, false, k); assert.equal(v.verdict, 'rejected', k); assert.equal(n.ok, false, k + ' is rejected by the Node analyzer too');
      assert.ok(v.checks.some((c) => !c.ok && FAILS[k].test(c.name)), k + ': ' + JSON.stringify(v.checks.filter((c) => !c.ok).map((c) => c.name)));
    }
    assert.deepEqual(U.verifyResult(t.pot).mismatches, [{ path: 'potBB', saved: '4.9', rebuilt: '4.8' }]);
    assert.equal(U.verifyResult(t.record).recordMatches, false, 'a changed record is never taken for the named one');
    assert.ok(U.verifyResult(t.record).checks.some((c) => !c.ok && /record key/.test(c.name)));
    // a result without an embedded record is verified against a loaded hand with the same record key
    const noRec = readJson(path.join(FI, 'workbench-result.json')); delete noRec.input.record;
    assert.equal(U.verifyResult(noRec).ok, false, 'no record: rejected');
    const rec = RH.parseJsonl(fs.readFileSync(H25, 'utf8')).records[0];
    const v2 = U.verifyResult(noRec, { findRecord: (key) => (key === RH.recordKey(rec) ? rec : null) });
    assert.equal(v2.ok, true); assert.equal(v2.recordFrom, 'the loaded hand with the same record key');
  } finally { an.close(); }
  // training streams in the typed limits: shared (batch 1) by default, deal with batches of 8 by default, bounds 1..64
  const lim = { deals: 20000, threads: 2, memMiB: 2048, timeoutMs: 60000 };
  assert.deepEqual(U.readLimits(lim).limits, lim, 'shared: no stream fields sent (the analyzer default)');
  assert.deepEqual(U.readLimits(Object.assign({ streams: 'deal', batchDeals: NaN }, lim)).limits, Object.assign({ streams: 'deal', batchDeals: 8 }, lim));
  assert.deepEqual(U.readLimits(Object.assign({ streams: 'deal', batchDeals: 64 }, lim)).limits.batchDeals, 64);
  for (const bad of [{ streams: 'deal', batchDeals: 65 }, { streams: 'deal', batchDeals: 0 }, { streams: 'shared', batchDeals: 8 }, { streams: 'both' }]) assert.equal(U.readLimits(Object.assign({}, lim, bad)).ok, false, JSON.stringify(bad));
  assert.equal(U.bitsOf(0.10318209464753425), '3fba6a244a0b3f68'); assert.equal(U.bitsOf(-1.0999999999999983), 'bff1999999999992');
  // bad lines are listed with their line numbers; good lines still load
  const good = fs.readFileSync(H25, 'utf8').trim();
  const p = U.parseHandsText('mixed.jsonl', good + '\n{nope\n{"format":"eightmax-workbench-recorded-hand","version":1}\n\n' + good + '\n');
  assert.equal(p.records.length, 2); assert.deepEqual(p.records.map((r) => r.line), [1, 5]);
  assert.deepEqual(p.errors.map((e) => e.line), [2, 3]); assert.match(p.errors[0].message, /Not valid JSON/); assert.match(p.errors[1].message, /Invalid recorded hand/);
  assert.equal(U.parseHandsText('a.json', JSON.stringify([JSON.parse(good), { x: 1 }])).errors[0].item, 2, 'a JSON array: the bad item is named');
  assert.equal(U.parseHandsText('r.json', fs.readFileSync(path.join(FI, 'workbench-result.json'), 'utf8')).kind, 'analysis-result', 'a result file is not taken for hands');
  // display and connection helpers
  assert.deepEqual([U.fmtBB(4), U.fmtBB(24.9), U.fmtBB(2.35), U.fmtBB(null)], ['4.0', '24.9', '2.35', '-']);
  assert.equal(U.categoryOf('raise', 0), 'bet'); assert.equal(U.categoryOf('raise', 2.5), 'raise');
  assert.equal(U.connectionFromStatus(null).state, 'offline-files-only');
  assert.equal(U.connectionFromStatus({ solver: { connection: 'verified' } }).state, 'service-connected');
  assert.equal(U.connectionFromStatus({ solver: { connection: 'not-available', code: 'solver-not-available' } }).state, 'solver-error');
  assert.equal(U.connectionFromStatus(undefined, 'fetch failed').state, 'solver-error');
  assert.equal(U.readLimits({ deals: 20000, threads: 2, memMiB: 2048, timeoutMs: 60000 }, { deals: 100000 }).ok, true);
  assert.equal(U.readLimits({ deals: 200000, threads: 2, memMiB: 2048, timeoutMs: 60000 }, { deals: 100000 }).ok, false, 'above the service maximum');
  assert.equal(U.readLimits({ deals: 999, threads: 0, memMiB: 2048, timeoutMs: 60000 }).problems.length, 2);
  assert.equal(U.SOLVER.build, '2e68f567199245a4'); assert.match(U.HONESTY, /no claim of game-theory-optimal play/);
  // the section never names the simulator, its controls, capture, input or the desktop host
  const src = fs.readFileSync(path.join(ROOT, 'src', 'solver-analysis-ui.js'), 'utf8');
  for (const w of ['simulator-controls', 'WorkbenchSimulator', 'simulatorControls', 'input-scheduler', 'WorkbenchInput', 'windows-input-driver', 'desktop-host', 'WorkbenchDesktop', 'simc-', 'estop', 'capture-manager', 'executeDecision', 'localStorage'])
    assert.ok(!src.includes(w), 'the section does not touch ' + w);
});

// ---------------------------------------------------------------------------------------------------- browser helpers
async function launch() {
  const browser = await chromium.launch(), context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1400, height: 1000 } }), page = await context.newPage();
  const errors = [], requests = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); page.on('dialog', (d) => d.accept());
  page.on('request', (r) => requests.push(r.url()));
  return { browser, page, errors, requests };
}
const status = (page) => page.textContent('#sa-status');
async function waitStatus(page, re, ms) { await page.waitForFunction((src) => new RegExp(src).test(document.getElementById('sa-status').textContent), re.source, { timeout: ms || 30000 }); }
const clearStatus = (page) => page.evaluate(() => { document.getElementById('sa-status').textContent = ''; });
async function importHands(page, files) { await clearStatus(page); await page.setInputFiles('#sa-hands-file', files); await waitStatus(page, /Imported \d+ recorded hand/); }
async function importResult(page, file) { await clearStatus(page); await page.setInputFiles('#sa-result-file', file); await waitStatus(page, new RegExp('Imported ' + path.basename(file).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '|not JSON|not a saved')); }
async function download(page, button) { const [d] = await Promise.all([page.waitForEvent('download'), page.click(button)]); return { name: d.suggestedFilename(), text: fs.readFileSync(await d.path(), 'utf8') }; }

test('offline (START.html as a file): hands, the BB decision, committed results, unsupported spots, tampered results, export round trip; no request, nothing stored', { skip, timeout: 240000 }, async () => {
  const { browser, page, errors, requests } = await launch(), dir = tmp('m64-ui-');
  await page.route(/^https?:\/\//, (route) => route.abort());
  try {
    await page.goto(url.pathToFileURL(path.join(ROOT, 'START.html')).href);
    const storageBefore = await page.evaluate(() => Object.keys(localStorage).sort());
    assert.equal(await page.isVisible('#sa-panel'), false, 'the section starts closed');
    await page.click('#sa-nav'); await page.waitForSelector('#sa-panel', { state: 'visible' });
    assert.equal(await page.getAttribute('#sa-connection', 'data-state'), 'offline-files-only');
    const solver = await page.textContent('#sa-solver');
    assert.match(solver, /EightMax 5\.35, build 2e68f567199245a4/); assert.match(solver, /Offline files only/); assert.match(solver, /not checked in the browser/);
    assert.equal(await page.isDisabled('#sa-analyze'), true, 'no solver run without the service');
    assert.equal(await page.evaluate(() => window.solverAnalysisPanel.serviceDetected), false);
    assert.equal(await page.evaluate(() => window.solverAnalysisPanel.executionEnabled), false);

    // a file with bad lines: every one is listed with its line number, the good line loads
    const good = fs.readFileSync(H25, 'utf8').trim(), mixed = path.join(dir, 'mixed.jsonl');
    fs.writeFileSync(mixed, good + '\n{nope\n{"format":"eightmax-workbench-recorded-hand","version":1}\n');
    await clearStatus(page); await page.setInputFiles('#sa-hands-file', mixed); await waitStatus(page, /Imported 1 recorded hand.*2 line/);
    const files = await page.textContent('#sa-files');
    assert.match(files, /mixed\.jsonl line 2: Not valid JSON/); assert.match(files, /mixed\.jsonl line 3: Invalid recorded hand/);
    await page.click('#sa-hands-clear');

    // the first-integration hand: the BB decision
    await importHands(page, H25);
    const sum = await page.textContent('#sa-hand-summary');
    assert.match(sum, /first-integration-bb-vs-co-open-2\.5\.jsonl, line 1/); assert.match(sum, /5:1:23d114c00577/); assert.match(sum, /tournament-8max/); assert.match(sum, /Independent replay of the whole hand in this browser.*: ok/);
    assert.equal(await page.inputValue('#sa-dp'), '7', 'the scenario hero decision is chosen');
    assert.equal(await page.$$eval('#sa-dp option', (o) => o.length), 14);
    const dp = await page.evaluate(() => { const d = window.solverAnalysisPanel.decisionPoint; return { ok: d.ok, pos: d.hero.position, cards: d.hero.cards, pot: d.bb.pot, toCall: d.bb.legal.toCall, min: d.bb.legal.minRaiseTo, max: d.bb.legal.maxRaiseTo, eff: d.bb.effectiveStack, street: d.street }; });
    assert.deepEqual(dp, { ok: true, pos: 'BB', cards: ['5d', '5h'], pot: 4.8, toCall: 1.5, min: 4, max: 24.9, eff: 24.9, street: 'preflop' });
    const node = await page.textContent('#sa-node');
    for (const re of [/pot 4\.8 BB \(480 chips\)/, /to call 1\.5 BB \(150 chips\)/, /Raise range4\.0 - 24\.9 BB \(400 - 2490 chips/, /Effective stack24\.9 BB/, /button seat 0, SB seat 1, BB seat 2/, /ante 0\.1 BB \(individual\)/, /Recorded actioncall to 2\.5 BB/, /preflop7COraise2\.52\.5no/, /maxRaiseTo ok/])
      assert.match(node, re);
    assert.equal(await page.getAttribute('#sa-translation', 'data-code'), 'ok'); assert.match(await page.textContent('#sa-translation'), /supported: 4 live seats \(CO, BTN, SB, BB\).*node path \[2, 0, 0\].*hero hand index 585/);
    assert.match(await page.textContent('#sa-result'), /No analysis result for this decision yet/);

    // the committed native result: verified here; source, frequencies, EVs, sizes, quality, time
    await importResult(page, path.join(FI, 'workbench-result.json'));
    assert.equal(await page.getAttribute('#sa-verdict', 'data-verdict'), 'structure-verified');
    assert.match(await page.textContent('#sa-verdict'), /^STRUCTURE VERIFIED in this browser - solver numbers NOT verified/);
    assert.equal(await page.getAttribute('#sa-verdict', 'class'), 'sa-warn', 'not shown as a green verified');
    assert.match(await page.textContent('#sa-checks'), /ok: translation: spec SHA-256 re-derived in this browser - 07aa001b/);
    assert.match(await page.textContent('#sa-checks'), /not checkable here: engine output recomputed/);
    assert.equal(await page.getAttribute('#sa-result', 'data-kind'), 'native-calculation');
    assert.match(await page.textContent('#sa-source-label'), /^Strategy source: native calculation - EightMax 5\.35 native calculation \(mwcli build 2e68f567199245a4\) \/ 500,000 deals/);
    const rows = await page.$$eval('#sa-actions tr', (trs) => trs.slice(1).map((tr) => Array.from(tr.children, (td) => td.textContent)));
    assert.deepEqual(rows, [
      ['Fold', 'fold', '-', '-', '0.36 %', '-1.100', '0.000', 'completed', 'yes'],
      ['Call 2.5', 'call', '2.5', '250', '4.23 %', '0.573', '0.084', 'completed', 'yes'],
      ['Raise to 7.5', 'raise', '7.5', '750', '60.13 %', '0.539', '0.149', 'completed', 'yes'],
      ['All-in 24.9', 'all-in', '24.9', '2490', '35.28 %', '0.334', '0.154', 'completed', 'yes']]);
    assert.match(await page.textContent('#sa-bet-sizes'), /7\.5 BB, 24\.9 BB/);
    assert.match(await page.textContent('#sa-coverage'), /Fallback influencesubstantial/); assert.match(await page.textContent('#sa-coverage'), /Largest fallback share46\.58 %/);
    assert.match(await page.textContent('#sa-warnings'), /WARNING influence-substantial/);
    { const W = readJson(path.join(FI, 'workbench-result.json')), esc = (x) => String(x).replace(/\./g, '\\.');   // the committed run's own times
      assert.match(await page.textContent('#sa-timing'), new RegExp('train ' + esc(W.timing.trainMs.toFixed(1)) + ' ms.*total ' + esc(W.timing.totalMs.toFixed(1)) + ' ms; peak memory ' + esc(W.resources.peakRssMiB.toFixed(1)) + ' MiB')); }
    assert.match(await page.textContent('#sa-result-honesty'), /no claim of game-theory-optimal play \(gtoClaim false\), accuracy not verified/);

    // replay: verified again from the record
    await clearStatus(page); await page.click('#sa-replay'); await waitStatus(page, /Verified again .*: structure-verified/);

    // export round trip of the shown result: the same bytes of JSON, verified again after re-import
    const ex = await download(page, '#sa-result-export');
    assert.equal(ex.name, 'solver-analysis-5_1_23d114c00577-a7.json');
    assert.deepEqual(JSON.parse(ex.text), readJson(path.join(FI, 'workbench-result.json')), 'exported unchanged');
    const back = path.join(dir, ex.name); fs.writeFileSync(back, ex.text);
    await importResult(page, back); assert.equal(await page.getAttribute('#sa-verdict', 'data-verdict'), 'structure-verified');
    assert.equal(R.canonical(JSON.parse(ex.text)), R.canonical(readJson(path.join(FI, 'workbench-result.json'))));

    // the precomputed result of the 2.0 open: its embedded record is added, its decision chosen
    await importResult(page, path.join(FI, 'precomputed-2.0-result.json'));
    assert.equal(await page.getAttribute('#sa-verdict', 'data-verdict'), 'structure-verified', 'the chart lookup is not checkable in a browser');
    assert.match(await page.textContent('#sa-hand-summary'), /5:1:5994bbf6173c/); assert.match(await page.textContent('#sa-node'), /pot 4\.3 BB/);
    assert.match(await page.textContent('#sa-source-label'), /^Strategy source: precomputed strategy - EightMax 5\.35 \/ chart 5\.18/);
    assert.match(await page.textContent('#sa-actions'), /Call 2\.0 \(chart: Call 1\)call2\.0200100\.00 %1\.704-precomputedyes/);
    assert.match(await page.textContent('#sa-checks'), /not checkable here: chart lookup repeated/);

    // unsupported: the chart refusal (reason shown, no strategy) and native-translation refusals of two spots
    await importResult(page, path.join(FI, 'chart-refusal-2.5-result.json'));
    assert.equal(await page.getAttribute('#sa-verdict', 'data-verdict'), 'verified');
    assert.equal(await page.getAttribute('#sa-result', 'data-kind'), 'none'); assert.match(await page.textContent('#sa-source-label'), /^Strategy source: unsupported/);
    assert.match(await page.textContent('#sa-errors'), /no-exact-precomputed-strategy: .*CO open size 2\.5 BB not in chart \(chart opens 2\.0 BB\)/);
    assert.equal(await page.$('#sa-actions'), null, 'no strategy for an unsupported decision');
    const REC = require('../tools/record-hands-0370m64.cjs'), SCEN = readJson(path.join(__dirname, 'fixtures', 'm64', 'translate', 'scenarios.json')).scenarios;
    const unsup = path.join(dir, 'unsupported.jsonl'), mk = (n) => { const s = SCEN.find((x) => x.name === n); return REC.runScenario(Object.assign({ label: s.name }, s.script)).record; };
    fs.writeFileSync(unsup, RH.toJsonl([mk('cash-straddle-3bb'), mk('unsupported-raise-nobody-covers')]));
    await importHands(page, unsup);
    assert.equal(await page.getAttribute('#sa-translation', 'data-code'), 'unsupported-cash-feature');
    assert.match(await page.textContent('#sa-translation'), /UNSUPPORTED by the native solver translation - unsupported-cash-feature: The engine supports only a 2 bb straddle \(this hand: 3 bb\)/);
    const second = await page.$$eval('#sa-hand option', (o) => o.map((x) => x.value).pop());
    await page.selectOption('#sa-hand', second);
    assert.equal(await page.inputValue('#sa-dp'), '6');
    assert.equal(await page.getAttribute('#sa-translation', 'data-code'), 'unsupported-size'); assert.match(await page.textContent('#sa-translation'), /no opponent can respond/);

    // tampered results: rejected, the failing check and the mismatching fields shown, the numbers not shown
    const t = tampered();
    for (const [k, r] of Object.entries(t)) {
      const f = path.join(dir, 'tampered-' + k + '.json'); fs.writeFileSync(f, JSON.stringify(r));
      await importResult(page, f);
      assert.equal(await page.getAttribute('#sa-verdict', 'data-verdict'), 'rejected', k);
      const failed = await page.$$eval('#sa-checks li', (li) => li.map((x) => x.textContent).filter((x) => x.startsWith('FAILED')));
      assert.ok(failed.some((x) => FAILS[k].test(x)), k + ': ' + failed.join(' | '));
      assert.equal(await page.$('#sa-actions'), null, k + ': no numbers of a rejected result');
      assert.match(await page.textContent('#sa-result'), /failed the verification above: its frequencies and EVs are NOT shown/);
      if (k === 'pot') assert.match(await page.textContent('#sa-mismatches'), /potBB4\.94\.8/);
    }
    assert.ok(!(await page.textContent('#sa-hand')).includes(RH.recordKey(t.record.input.record)), 'a changed embedded record is not added to the loaded hands');

    // export the loaded hands (canonical JSONL) and import them into a fresh page: the same records
    const hx = await download(page, '#sa-hands-export');
    const loaded = await page.evaluate(() => window.solverAnalysisPanel.hands.map((h) => h.key));
    assert.equal(hx.name, 'recorded-hands-' + loaded.length + '.jsonl');
    const parsed = RH.parseJsonl(hx.text); assert.deepEqual(parsed.errors, []); assert.deepEqual(parsed.records.map((r) => RH.recordKey(r)), loaded);
    assert.equal(parsed.records.findIndex((r) => RH.recordKey(r) === '5:1:23d114c00577'), 0);
    assert.equal(RH.toLine(parsed.records[0]) + '\n', fs.readFileSync(H25, 'utf8'), 'the first-integration record is exported byte for byte');
    const hf = path.join(dir, hx.name); fs.writeFileSync(hf, hx.text);
    await page.reload(); await page.click('#sa-nav'); await importHands(page, hf);
    assert.deepEqual(await page.evaluate(() => window.solverAnalysisPanel.hands.map((h) => h.key)), loaded);

    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).sort()), storageBefore, 'the section stores nothing');
    assert.deepEqual(requests.filter((u) => !/^(file|blob|data):/.test(u)), [], 'no request left the page');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); rm(dir); }
});

// ---------------------------------------------------------------------------------------------------- with the analysis service
function fakeProgram(dir, name, trainMode) {
  const f = path.join(dir, name);
  fs.writeFileSync(f, "'use strict';\nconst a = process.argv.slice(2);\nprocess.env.M64_FAKE_MODE = a[0] === '--build-id' ? 'ok-canned' : " + JSON.stringify(trainMode) + ';\nrequire(' + JSON.stringify(FAKE) + ');\n');
  return { program: f, runner: process.execPath, expectedSha256: sha(fs.readFileSync(f)), env: {} };
}
async function openServed(svcUrl, port) {
  const s = await launch();
  await s.page.route(/^https?:\/\//, (route) => (new URL(route.request().url()).host === '127.0.0.1:' + port ? route.continue() : route.abort()));
  await s.page.goto(svcUrl); await s.page.click('#sa-nav');
  await s.page.waitForFunction(() => { const c = document.getElementById('sa-connection'); return c && c.dataset.state !== 'checking' && c.dataset.state !== 'offline-files-only'; }, null, { timeout: 30000 });
  return s;
}
async function chooseDecision(page, file, k) {
  await importHands(page, file);
  const key = RH.recordKey(RH.parseJsonl(fs.readFileSync(file, 'utf8')).records[0]);
  const v = await page.$$eval('#sa-hand option', (o, kk) => o.find((x) => x.textContent.includes(kk)).value, key);
  await page.selectOption('#sa-hand', v); await page.selectOption('#sa-dp', String(k));
}
async function setRequest(page, o) {
  if (o.source !== undefined) await page.selectOption('#sa-source', o.source);
  if (o.streams !== undefined) await page.selectOption('#sa-streams', o.streams);
  for (const [id, v] of [['#sa-deals', o.deals], ['#sa-threads', o.threads], ['#sa-mem', o.memMiB], ['#sa-timeout', o.timeoutS], ['#sa-batch', o.batchDeals]]) if (v !== undefined) await page.fill(id, String(v));
}
async function waitJobEnd(page, ms) {
  await page.waitForFunction(() => { const p = document.getElementById('sa-progress'); return !window.solverAnalysisPanel.job && p.dataset.state && p.dataset.state !== 'running'; }, null, { timeout: ms || 60000 });
  return page.getAttribute('#sa-progress', 'data-state');
}
const apiOnly = (requests, port) => requests.filter((u) => /^https?:/.test(u)).map((u) => new URL(u)).filter((x) => !(x.host === '127.0.0.1:' + port && (x.pathname === '/' || x.pathname === '/favicon.ico' || x.pathname.startsWith('/api/analysis/'))));   // (the favicon: the browser's own request)

test('served by the analysis service (fake solver): an analysis requested from the section finishes; a hanging one is cancelled from the section', { skip, timeout: 240000 }, async () => {
  const S = require('../analysis/service.cjs'), A = require('../analysis/analyzer.cjs');
  const dir = tmp('m64-ui-svc-'), wb = path.join(dir, 'work'); fs.mkdirSync(wb);
  const an = A.createAnalyzer({ root: ROOT, workBase: wb, cache: false, testProgram: fakeProgram(dir, 'hang-in-training.cjs', 'hang') });
  const svc = S.createService({ port: 0, root: ROOT, analyzer: an }), st = await svc.start(); assert.equal(st.ok, true, JSON.stringify(st));
  let s = null;
  try {
    s = await openServed(st.url, st.port); const page = s.page;
    assert.equal(await page.evaluate(() => window.solverAnalysisPanel.serviceDetected), true);
    assert.equal(await page.getAttribute('#sa-connection', 'data-state'), 'service-connected');
    const solver = await page.textContent('#sa-solver');
    assert.match(solver, /TEST PROGRAM/); assert.match(solver, /Identity verificationNOT verified \(test program\)/); assert.match(solver, /Service limits \(maximum\)deals 2000000, threads 2, memMiB 2048/);
    assert.equal(await page.inputValue('#sa-deals'), '500000'); assert.equal(await page.inputValue('#sa-threads'), '2'); assert.equal(await page.inputValue('#sa-mem'), '2048');
    assert.equal(await page.inputValue('#sa-streams'), 'shared'); assert.equal(await page.inputValue('#sa-batch'), '1');
    await page.selectOption('#sa-streams', 'deal'); assert.equal(await page.inputValue('#sa-batch'), '8', 'deal streams: batches of 8 by default');
    await page.selectOption('#sa-streams', 'shared'); assert.equal(await page.inputValue('#sa-batch'), '1');

    // 1. the 2.0 open, source auto: the exact precomputed strategy (no solver run); verified in the browser
    await chooseDecision(page, H20, 7);
    assert.equal(await page.isDisabled('#sa-analyze'), false);
    await setRequest(page, { source: 'auto', deals: 20000, threads: 2, memMiB: 2048, timeoutS: 120, streams: 'deal', batchDeals: 16 });
    await page.click('#sa-analyze');
    assert.equal(await waitJobEnd(page), 'done');
    assert.equal(await page.getAttribute('#sa-verdict', 'data-verdict'), 'structure-verified', 'a chart result: the lookup is not checkable in a browser');
    assert.match(await page.textContent('#sa-verdict'), /analysis service job job-1-/);
    assert.equal(await page.getAttribute('#sa-result', 'data-kind'), 'precomputed-strategy');
    assert.match(await page.textContent('#sa-actions'), /Call 2\.0 \(chart: Call 1\)call2\.0200100\.00 %/);
    const shown = await page.evaluate(() => window.solverAnalysisPanel.shown.result.request.limits);
    assert.deepEqual([shown.deals, shown.threads, shown.memMiB, shown.timeoutMs, shown.streams, shown.batchDeals], [20000, 2, 2048, 120000, 'deal', 16], 'the limits typed in the section were used');
    await setRequest(page, { streams: 'shared' });

    // 2. limits above the service maximum are refused before anything runs
    await setRequest(page, { source: 'native', deals: 3000000 }); await clearStatus(page); await page.click('#sa-analyze');
    await waitStatus(page, /Not requested: Deals must be a whole number 1000\.\.2000000/);

    // 3. the 2.5 open, native, with a solver that hangs in training: cancelled from the section
    await chooseDecision(page, H25, 7);
    await setRequest(page, { source: 'native', deals: 1000, threads: 1, memMiB: 256, timeoutS: 120 });
    await page.click('#sa-analyze');
    await page.waitForFunction(() => window.solverAnalysisPanel.job && window.solverAnalysisPanel.job.stage === 'train', null, { timeout: 30000 });
    assert.equal(await page.isDisabled('#sa-analyze'), true, 'one job at a time'); assert.equal(await page.isDisabled('#sa-cancel'), false);
    const t0 = Date.now(); await page.click('#sa-cancel');
    assert.equal(await waitJobEnd(page, 30000), 'cancelled'); assert.ok(Date.now() - t0 < 20000);
    assert.equal(await page.getAttribute('#sa-result', 'data-kind'), 'none');
    assert.match(await page.textContent('#sa-errors'), /analysis-cancelled/); assert.equal(await page.$('#sa-actions'), null);
    assert.equal(await page.isDisabled('#sa-analyze'), false, 'free again'); assert.equal(await page.isDisabled('#sa-cancel'), true);
    assert.equal(svc.busy(), false);
    assert.deepEqual(apiOnly(s.requests, st.port).map(String), [], 'only the page and api/analysis/ of the service were requested');
    assert.deepEqual(s.errors, []);
  } finally { if (s) await s.browser.close(); await svc.stop(); an.close(); rm(dir); }
  assert.equal(fs.existsSync(dir), false);
});

test('real mwcli through the service: a small native calculation from the section (state SHA-256 as committed), another one cancelled', { skip: skip || (REAL ? false : 'EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35'), timeout: 300000 }, async () => {
  const S = require('../analysis/service.cjs');
  const dir = tmp('m64-ui-real-');
  const svc = S.createService({ port: 0, root: ROOT, analyzerConfig: { workBase: dir, cache: false } }), st = await svc.start(); assert.equal(st.ok, true, JSON.stringify(st));
  let s = null;
  try {
    s = await openServed(st.url, st.port); const page = s.page;
    assert.equal(await page.getAttribute('#sa-connection', 'data-state'), 'service-connected');
    assert.match(await page.textContent('#sa-solver'), /solver identity verified/); assert.match(await page.textContent('#sa-solver'), /linux-5\.35/);
    await chooseDecision(page, H25, 7);
    await setRequest(page, { source: 'native', deals: 20000, threads: 2, memMiB: 2048, timeoutS: 300 });
    const t0 = Date.now(); await page.click('#sa-analyze');
    assert.equal(await waitJobEnd(page, 240000), 'done');
    const ms = Date.now() - t0;
    assert.equal(await page.getAttribute('#sa-verdict', 'data-verdict'), 'structure-verified', await page.textContent('#sa-checks'));
    assert.equal(await page.getAttribute('#sa-result', 'data-kind'), 'native-calculation');
    const r = await page.evaluate(() => window.solverAnalysisPanel.shown.result);
    assert.equal(r.reproducibility.stateSha256, '7aae9b2937628123dc08142c2915fee6215bdf4b4a59d9ab83fc67421535f48a');
    assert.equal(r.solver.identityVerified, true); assert.equal(r.request.limits.deals, 20000);
    assert.equal((await page.$$('#sa-actions tr')).length - 1, r.actions.length);
    assert.match(await page.textContent('#sa-checks'), /ok: translation: spec SHA-256 re-derived in this browser/);
    console.log('# real mwcli from the section: 20,000 deals, ' + ms + ' ms in the page (train ' + r.timing.trainMs + ' ms, node ' + r.timing.nodeMs + ' ms, EV ' + r.timing.evMs + ' ms)');
    // a larger run, cancelled while it trains
    await setRequest(page, { source: 'native', deals: 400000, threads: 2, memMiB: 2048, timeoutS: 300 });
    await page.click('#sa-analyze');
    await page.waitForFunction(() => window.solverAnalysisPanel.job && window.solverAnalysisPanel.job.stage === 'train', null, { timeout: 60000 });
    const t1 = Date.now(); await page.click('#sa-cancel');
    assert.equal(await waitJobEnd(page, 60000), 'cancelled');
    console.log('# cancelled from the section after ' + (Date.now() - t1) + ' ms');
    assert.match(await page.textContent('#sa-errors'), /analysis-cancelled/);
    assert.deepEqual(s.errors, []);
  } finally { if (s) await s.browser.close(); await svc.stop(); rm(dir); }
});
