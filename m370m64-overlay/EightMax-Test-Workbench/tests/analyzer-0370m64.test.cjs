'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.4: the ANALYZER (analysis/analyzer.cjs) - recorded decision -> analysis result.
//  - request normalisation and bounds; the trained-state cache (LRU by entries and bytes, broken entries, never in the app folder);
//  - the chart path: 'auto' takes an exact chart, 'precomputed' refuses with the chart's reasons, an approximation only when allowed;
//  - every result passes the result format and the decision validator; a candidate that fails the decision validation becomes an
//    error without actions (the rejected numbers are kept for diagnosis); invalid input gives an error with its code;
//  - solver faults through the fake CLI (crash, refusals, corrupt output, wrong build, hang -> time limit, cancel): an error result,
//    no actions, no work folder left; a test program never gives an exact native result (its identity is never verified);
//  - verifyResult() finds tampering; with the real EightMax 5.35 mwcli (EIGHTMAX_M64_MWCLI, Linux build): native calculation, cache,
//    bit-identical recomputation, cancel and time limit (skipped without it).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const A = require('../analysis/analyzer.cjs'), MB = require('../analysis/mwcli-bridge.cjs'), SI = require('../analysis/solver-identity.cjs');
const R = require('../src/solver-analysis-result.js'), DV = require('../src/decision-validator.js'), RH = require('../src/recorded-hand.js'), HR = require('../src/hand-replay.js');

const ROOT = path.join(__dirname, '..'), FAKE = path.join(__dirname, 'fixtures', 'm64-fake-mwcli.cjs');
const HANDS = path.join(ROOT, 'examples', 'solver-analysis', 'hands'), FI = path.join(ROOT, 'examples', 'solver-analysis', 'first-integration');
const line = (f) => fs.readFileSync(path.join(HANDS, f), 'utf8').split('\n').filter(Boolean)[0];
const REC25 = line('first-integration-bb-vs-co-open-2.5.jsonl'), REC20 = line('first-integration-bb-vs-co-open-2.0.jsonl');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const rm = (d) => fs.rmSync(d, { recursive: true, force: true });
const leftovers = (wb) => (fs.existsSync(wb) ? fs.readdirSync(wb).filter((f) => f !== 'state-cache') : []);
const MW = process.env.EIGHTMAX_M64_MWCLI ? path.resolve(process.env.EIGHTMAX_M64_MWCLI) : null;
const REAL = !!(MW && fs.existsSync(MW) && sha(fs.readFileSync(MW)) === SI.PINNED.linuxMwcli.sha256);
const noSolver = (wb, extra) => A.createAnalyzer(Object.assign({ root: ROOT, workBase: wb, cache: false, env: {}, platform: 'linux' }, extra || {}));
function fakeAnalyzer(wb, mode, extra) {
  return A.createAnalyzer(Object.assign({ root: ROOT, workBase: wb, cache: false,
    testProgram: { program: FAKE, runner: process.execPath, expectedSha256: sha(fs.readFileSync(FAKE)), env: Object.assign({ M64_FAKE_MODE: mode }, (extra && extra.fakeEnv) || {}) } }, extra && extra.cfg || {}));
}
function wellFormed(r, what) {
  const v = R.validate(r); assert.equal(v.ok, true, what + ': ' + JSON.stringify(v.problems));
  if (r.source.kind === 'none') { assert.deepEqual(r.actions, [], what + ': a refusal recommends nothing'); assert.ok(r.errors.length > 0, what + ': it names its reason'); }
  assert.equal(r.gtoClaim, false); assert.equal(r.accuracyVerified, false);
}

test('normaliseRequest: defaults, bounds and refusals', () => {
  const d = A.normaliseRequest({});
  assert.equal(d.ok, true);
  assert.deepEqual(d.request, { source: 'auto', allowApproximation: false, limits: { deals: 500000, threads: 2, memMiB: 2048, timeoutMs: 900000, evSamples: 20000, evSeed: 7, streams: 'shared', batchDeals: 1 }, evMethod: 'auto', ev: true, seed: 1899539349, menus: 'default', payoff: 'chip' });
  assert.equal(A.normaliseRequest({ source: 'native', limits: { deals: 20000, threads: 1 } }).request.limits.deals, 20000);
  const bad = A.normaliseRequest({ source: 'gto', allowApproximation: 'yes', limits: { deals: 5, threads: 999, nonsense: 1, memMiB: 1.5 }, evMethod: 'magic', ev: 1, seed: -1, menus: 'huge', payoff: 'usd' });
  assert.equal(bad.ok, false);
  for (const w of ['source', 'allowApproximation', 'limits.deals', 'limits.threads', 'unknown limit nonsense', 'limits.memMiB', 'evMethod', 'ev must', 'seed', 'menus', 'payoff'])
    assert.ok(bad.problems.some((p) => p.includes(w)), w + ' in ' + JSON.stringify(bad.problems));
  assert.equal(A.normaliseRequest({ limits: 7 }).ok, false);
  assert.equal(A.normaliseRequest({ limits: { evSamples: 15 } }).ok, false); assert.equal(A.normaliseRequest({ limits: { evSamples: 16 } }).ok, true);
  assert.equal(A.BOUNDS.deals.min, MB.LIMITS.deals.min); assert.equal(A.BOUNDS.memMiB.max, MB.LIMITS.memMiB.max);
});

test('training streams: shared (one thread) by default; deal streams with batchDeals 8 by default; the spec, the cache key and the result say which', () => {
  const lim = (l) => A.normaliseRequest({ limits: l });
  assert.deepEqual([lim({}).request.limits.streams, lim({}).request.limits.batchDeals], ['shared', 1]);
  assert.deepEqual([lim({ streams: 'deal' }).request.limits.streams, lim({ streams: 'deal' }).request.limits.batchDeals], ['deal', A.DEAL_BATCH_DEFAULT]);
  assert.equal(A.DEAL_BATCH_DEFAULT, 8);
  assert.equal(lim({ streams: 'deal', batchDeals: 64 }).request.limits.batchDeals, 64);
  for (const bad of [{ streams: 'deal', batchDeals: 65 }, { streams: 'deal', batchDeals: 0 }, { streams: 'deal', batchDeals: 2.5 }, { batchDeals: 8 }, { streams: 'both' }, { streams: 1 }]) assert.equal(lim(bad).ok, false, JSON.stringify(bad));
  const sh = A.translateOpts(lim({}).request), dl = A.translateOpts(lim({ streams: 'deal', batchDeals: 16 }).request);
  assert.equal(sh.actionStreams, undefined); assert.deepEqual([dl.actionStreams, dl.batchDeals], ['deal', 16]);
  const base = tmp('m64-cache-streams-');
  try {
    const C = A.createStateCache({ dir: path.join(base, 'c') }), f = () => { const p = path.join(base, 's'); fs.writeFileSync(p, 'abc'); return p; };
    const meta = { stateSha256: sha(Buffer.from('abc')), stateBytes: 3 }, key = 'e'.repeat(64);
    assert.equal(C.put(key, 16000, f(), meta).ok, true);
    assert.equal(C.put(key, 16000, f(), meta, { streams: 'deal', batchDeals: 8 }).ok, true);
    assert.deepEqual(C.list().map((x) => x.key).sort(), [key + '-16000', key + '-16000-deal8']);
    assert.ok(C.get(key, 16000)); assert.ok(C.get(key, 16000, { streams: 'deal', batchDeals: 8 })); assert.equal(C.get(key, 16000, { streams: 'deal', batchDeals: 4 }), null);
    assert.equal(C.clear(), true);
  } finally { rm(base); }
});

test('state cache: entries by spec SHA-256 + deals, LRU eviction by count and bytes, broken entries removed, never inside the app folder', async () => {
  const base = tmp('m64-cache-');
  try {
    const C = A.createStateCache({ dir: path.join(base, 'c'), maxEntries: 2, maxBytes: 1000 });
    const put = (n, bytes, deals) => { const f = path.join(base, 's' + n); fs.writeFileSync(f, Buffer.alloc(bytes, n)); return C.put(String(n).repeat(64).slice(0, 64), deals || 1000, f, { stateSha256: sha(Buffer.alloc(bytes, n)), stateBytes: bytes }); };
    assert.equal(put(1, 100).ok, true); await new Promise((r) => setTimeout(r, 20));
    assert.equal(put(2, 100).ok, true); await new Promise((r) => setTimeout(r, 20));
    assert.ok(C.get('1'.repeat(64), 1000), 'entry 1 found (and now most recently used)'); await new Promise((r) => setTimeout(r, 20));
    assert.equal(C.get('1'.repeat(64), 2000), null, 'another deal count is another entry');
    assert.equal(put(3, 100).ok, true);
    assert.deepEqual(C.list().map((x) => x.key[0]).sort(), ['1', '3'], 'the least recently used entry (2) was evicted');
    assert.equal(put(4, 950).ok, true);
    assert.deepEqual(C.list().map((x) => x.key[0]), ['4'], 'bytes bound: the older entries make room for the new one');
    // a broken entry (state size differs from its meta) is removed on get
    fs.appendFileSync(path.join(C.dir, '4'.repeat(64) + '-1000.state'), 'x');
    assert.equal(C.get('4'.repeat(64), 1000), null); assert.equal(C.list().length, 0);
    assert.equal(C.clear(), true); assert.equal(fs.existsSync(C.dir), false);
    const inside = A.createStateCache({ dir: path.join(ROOT, 'state-cache-test'), appRoot: ROOT });
    assert.match(inside.refused, /inside the application folder/);
    assert.equal(inside.put('a'.repeat(64), 1000, path.join(base, 'nope'), {}).ok, false); assert.equal(fs.existsSync(path.join(ROOT, 'state-cache-test')), false);
  } finally { rm(base); }
});

test('chart path: auto takes the exact 5.18 chart for the 2.0 bb open; every action legal; verifyResult repeats the lookup bit for bit', async () => {
  const wb = tmp('m64-an-'), an = noSolver(wb);
  try {
    const progress = [];
    const r = await an.analyze(REC20, 7, { onProgress: (p) => progress.push(p.stage) });
    wellFormed(r, '2.0 auto');
    assert.equal(r.source.kind, 'precomputed-strategy'); assert.equal(r.coverage.status, 'exact');
    assert.equal(DV.validate(HR.decisionPoint(RH.parseJsonl(REC20).records[0], 7), r).ok, true);
    assert.deepEqual(r.actions.map((a) => [a.id, a.label, a.chartLabel, a.frequency]), [['fold', 'Fold', 'Fold', 0], ['call', 'Call 2', 'Call 1', 1], ['raise:700', 'Raise to 7', '3-bet 7', 0], ['all-in', 'All-in 24.9', 'All-in 24.9', 0]]);
    assert.deepEqual(r.actions.map((a) => a.evBB.toFixed(3)), ['0.000', '1.704', '0.948', '1.460']);
    assert.equal(r.hero.class169, '55'); assert.equal(r.reproducibility.chartSha256, r.source.detail.sha256); assert.match(r.reproducibility.chartSha256, /^[0-9a-f]{64}$/);
    assert.ok(progress.includes('replay') && progress.includes('lookup') && progress.includes('done'));
    assert.equal(r.input.recordSha256, sha(RH.toLine(RH.parseJsonl(REC20).records[0])));
    const v = await an.verifyResult(r); assert.equal(v.ok, true, JSON.stringify(v.checks.filter((c) => !c.ok)));
    assert.ok(v.checks.some((c) => c.name === 'chart frequencies and EVs bit-identical' && c.ok));
    // the same decision as a JSON object instead of a JSON line, and k = 0 (UTG's first-in decision) is also in the chart
    assert.equal((await an.analyze(JSON.parse(REC20), 7)).source.kind, 'precomputed-strategy');
    assert.equal((await an.analyze(REC25, 0, { source: 'precomputed' })).coverage.status, 'exact');
  } finally { an.close(); rm(wb); }
});

test('chart path: the 2.5 bb open is refused with every reason; an approximation only with allowApproximation, labelled and mapped to legal actions', async () => {
  const wb = tmp('m64-an-'), an = noSolver(wb);
  try {
    const u = await an.analyze(REC25, 7, { source: 'precomputed' });
    wellFormed(u, '2.5 precomputed');
    assert.equal(u.coverage.status, 'unsupported'); assert.equal(u.errors[0].code, 'no-exact-precomputed-strategy');
    assert.match(u.errors[0].message, /\[8max-518\] CO open size 2\.5 BB not in chart \(chart opens 2\.0 BB\)/); assert.match(u.errors[0].message, /\[8max-pushfold\]/);
    const a = await an.analyze(REC25, 7, { source: 'precomputed', allowApproximation: true });
    wellFormed(a, '2.5 approximation');
    assert.equal(a.coverage.status, 'approximate'); assert.match(a.source.label, /^APPROXIMATION - /);
    assert.ok(a.coverage.warnings.some((w) => w.code === 'approximation'));
    assert.deepEqual(a.actions.map((x) => [x.id, x.label]), [['fold', 'Fold (chart: Fold)'], ['call', 'Call 2.5 (chart: Call 1)'], ['raise:700', 'Raise to 7 (chart: 3-bet 7)'], ['all-in', 'All-in 24.9 (chart: All-in 24.9)']]);
    assert.ok(a.source.detail.mapping.some((m) => /2\.5/.test(m.from) && /2\.0/.test(m.to)), JSON.stringify(a.source.detail.mapping));
    assert.ok(a.source.detail.mapping.some((m) => m.to === 'call' && /2\.5 bb/.test(m.note)));
    const v = await an.verifyResult(a); assert.equal(v.ok, true, JSON.stringify(v.checks.filter((c) => !c.ok)));
    const vu = await an.verifyResult(u); assert.equal(vu.ok, true, JSON.stringify(vu.checks.filter((c) => !c.ok)));
  } finally { an.close(); rm(wb); }
});

test('invalid input and no solver program: an error with its code, never an action', async () => {
  const wb = tmp('m64-an-'), an = noSolver(wb);
  try {
    const cases = [['{nope', 7, {}, 'invalid-record'], [{ format: 'x' }, 7, {}, 'invalid-record'], [REC25, 99, {}, 'invalid-decision-point'], [REC25, -1, {}, 'invalid-action-index'],
      [REC25, 7, { source: 'magic', limits: { deals: 1 } }, 'invalid-request'], [REC25, 7, { source: 'native' }, 'solver-not-available']];
    for (const [rec, k, o, c] of cases) {
      const r = await an.analyze(rec, k, o);
      wellFormed(r, c); assert.equal(r.coverage.status, 'error'); assert.equal(r.errors[0].code, c);
    }
    const bad = await an.analyze(REC25, 7, { source: 'magic' });
    assert.deepEqual(bad.source.detail.given, { source: 'magic' }); assert.equal(bad.request.source, 'auto', 'the request block holds valid values only');
    // auto: no chart for 2.5 and no solver: both reasons; with allowApproximation: the labelled approximation
    const au = await an.analyze(REC25, 7, {});
    assert.deepEqual(au.errors.map((e) => e.code), ['solver-not-available', 'no-exact-precomputed-strategy']); assert.deepEqual(au.actions, []);
    assert.equal((await an.analyze(REC25, 7, { allowApproximation: true })).coverage.status, 'approximate');
    const id = await an.identity(); assert.equal(id.ok, false); assert.equal(id.code, 'solver-not-available');
    an.close();
    assert.equal((await an.analyze(REC20, 7)).errors[0].code, 'analyzer-closed');
  } finally { an.close(); rm(wb); }
});

test('a candidate that fails the decision validation becomes an error without actions; the rejected numbers are kept', async () => {
  const wb = tmp('m64-an-');
  const an = noSolver(wb, { testHooks: { beforeValidation: (parts) => { if (parts.source.kind === 'precomputed-strategy') { parts.actions[2].toChips = 5000; parts.actions[2].toBB = 50; } } } });
  try {
    const r = await an.analyze(REC20, 7);
    wellFormed(r, 'rejected');
    assert.equal(r.coverage.status, 'error'); assert.equal(r.source.kind, 'none'); assert.equal(r.errors[0].code, 'decision-validation-failed');
    assert.equal(r.source.detail.attemptedKind, 'precomputed-strategy');
    assert.ok(r.source.detail.rejected.problems.some((p) => p.code === 'raise-above-max'), JSON.stringify(r.source.detail.rejected.problems));
    assert.equal(r.source.detail.rejected.actions[2].toChips, 5000);
    assert.deepEqual(r.actions, []); assert.equal(R.summary(r).mostFrequent, null);
  } finally { an.close(); rm(wb); }
});

test('fake CLI faults: every failure is an error result without actions, and no work folder is left behind', async () => {
  const expect = { 'crash-signal': /^solver-crashed$/, 'exit-1': /^solver-refused$/, 'exit-2': /^solver-usage-error$/, 'exit-3': /^solver-checkpoint-unreadable$/, 'exit-4': /^solver-save-failed$/,
    'corrupt-json': /^solver-output-corrupt$/, 'truncated-json': /^solver-output-corrupt$/, 'wrong-schema': /^solver-output-corrupt$/, 'ok-canned': /^node-mismatch$/, 'nan-frequencies': /^solver-output-corrupt$|^node-mismatch$/ };
  for (const [mode, re] of Object.entries(expect)) {
    const wb = tmp('m64-fk-'), an = fakeAnalyzer(wb, mode);
    try {
      const r = await an.analyze(REC25, 7, { source: 'native', limits: { deals: 1000, timeoutMs: 60000 } });
      wellFormed(r, mode); assert.equal(r.coverage.status, 'error', mode); assert.match(r.errors[0].code, re, mode + ': ' + r.errors[0].code + ' ' + r.errors[0].message);
      assert.equal(r.solver.identityVerified, false, mode);
      assert.deepEqual(leftovers(wb), [], mode + ': work folders removed');
    } finally { an.close(); rm(wb); }
  }
  const wb = tmp('m64-fk-'), an = fakeAnalyzer(wb, 'wrong-build');
  try { const r = await an.analyze(REC25, 7, { source: 'native' }); wellFormed(r, 'wrong-build'); assert.match(r.errors[0].code, /build/); } finally { an.close(); rm(wb); }
});

test('fake CLI: a hanging solver is stopped by the time limit, a cancel stops it at once; the analyzer works again afterwards', async () => {
  // the fake answers --build-id normally and hangs in training (it ignores SIGTERM: the bridge must kill it)
  const dir = tmp('m64-hang-'), script = path.join(dir, 'hang-in-training.cjs');
  fs.writeFileSync(script, "'use strict';\nconst a = process.argv.slice(2);\nprocess.env.M64_FAKE_MODE = a[0] === '--build-id' ? 'ok-canned' : 'hang';\nrequire(" + JSON.stringify(FAKE) + ');\n');
  const wb = tmp('m64-fk-'), an = A.createAnalyzer({ root: ROOT, workBase: wb, cache: false, testProgram: { program: script, runner: process.execPath, expectedSha256: sha(fs.readFileSync(script)), env: {} } });
  try {
    assert.equal((await an.identity()).ok, true);
    let t0 = Date.now();
    const r = await an.analyze(REC25, 7, { source: 'native', limits: { deals: 1000, timeoutMs: 3000 } });
    wellFormed(r, 'timeout'); assert.match(r.errors[0].code, /timeout/); assert.ok(Date.now() - t0 < 20000, 'stopped near the limit (' + (Date.now() - t0) + ' ms)');
    assert.deepEqual(leftovers(wb), []);
    const ac = new AbortController(); t0 = Date.now(); setTimeout(() => ac.abort(), 700);
    const c = await an.analyze(REC25, 7, { source: 'native', limits: { deals: 1000, timeoutMs: 600000 }, signal: ac.signal });
    wellFormed(c, 'cancel'); assert.equal(c.errors[0].code, 'analysis-cancelled'); assert.ok(Date.now() - t0 < 15000, 'cancelled promptly (' + (Date.now() - t0) + ' ms)');
    const pre = await an.analyze(REC20, 7); assert.equal(pre.coverage.status, 'exact', 'the analyzer still works');
  } finally { an.close(); rm(wb); rm(dir); }
});

test('the verified program file is checked again before every later start: replaced after training -> no node query, an error; replaced between analyses -> refused', async () => {
  // a test program that changes its own file while it trains (the file is replaced after its identity was verified) and leaves a
  // marker when it is started for a node query
  const dir = tmp('m64-toctou-'), script = path.join(dir, 'changes-itself.cjs'), marker = path.join(dir, 'node-started');
  fs.writeFileSync(script, "'use strict';\nconst fs = require('node:fs'), a = process.argv.slice(2);\n"
    + "if (a[0] === '--node') fs.writeFileSync(" + JSON.stringify(marker) + ", 'started');\n"
    + "if (!String(a[0]).startsWith('--') && process.env.M64_CHANGE === '1') fs.appendFileSync(__filename, '\\n// changed while training\\n');\n"
    + "process.env.M64_FAKE_MODE = 'ok-canned';\nrequire(" + JSON.stringify(FAKE) + ');\n');
  const expectedSha256 = sha(fs.readFileSync(script));
  const wb = tmp('m64-fk-'), mk = (change) => A.createAnalyzer({ root: ROOT, workBase: wb, cache: false, testProgram: { program: script, runner: process.execPath, expectedSha256, env: { M64_CHANGE: change ? '1' : '0' } } });
  let an = mk(false);
  try {
    // unchanged: training and the node query run (the canned output is another study: node-mismatch)
    let r = await an.analyze(REC25, 7, { source: 'native', limits: { deals: 1000, timeoutMs: 60000 } });
    wellFormed(r, 'unchanged'); assert.equal(r.errors[0].code, 'node-mismatch'); assert.equal(fs.existsSync(marker), true, 'the node query ran'); fs.rmSync(marker);
    an.close(); an = mk(true);
    r = await an.analyze(REC25, 7, { source: 'native', limits: { deals: 1000, timeoutMs: 60000 } });
    wellFormed(r, 'changed during training'); assert.equal(r.coverage.status, 'error');
    assert.equal(r.errors[0].code, SI.CODES.shaMismatch, r.errors[0].code + ' ' + r.errors[0].message);
    assert.match(r.errors[0].message, /changed after it was verified.*node not started/);
    assert.equal(fs.existsSync(marker), false, 'the changed program was not started for the node query');
    assert.deepEqual(r.actions, []); assert.deepEqual(leftovers(wb), [], 'work folders removed');
    // the next analysis with the same analyzer: the identity check fails at once (the file still differs from the verified one)
    r = await an.analyze(REC25, 7, { source: 'native', limits: { deals: 1000, timeoutMs: 60000 } });
    wellFormed(r, 'next analysis'); assert.equal(r.errors[0].code, SI.CODES.shaMismatch);
    assert.equal(fs.existsSync(marker), false);
  } finally { an.close(); rm(wb); rm(dir); }
});

test('a test program never gives an exact native result: its identity is not verified (crafted outputs of the real decision)', async () => {
  const wb = tmp('m64-fk-'), dir = tmp('m64-crafted-');
  try {
    const script = path.join(dir, 'crafted-mwcli.cjs');
    fs.writeFileSync(script, "'use strict';\nconst fs = require('fs'), a = process.argv.slice(2);\n"
      + "if (a[0] === '--node') process.stdout.write(fs.readFileSync(" + JSON.stringify(path.join(FI, 'expected-node-output.json')) + "));\n"
      + "else if (a[0] === '--ev') process.stdout.write(fs.readFileSync(" + JSON.stringify(path.join(FI, 'expected-ev-output.json')) + "));\n"
      + 'else require(' + JSON.stringify(FAKE) + ');\n');
    const an = A.createAnalyzer({ root: ROOT, workBase: wb, cache: false, testProgram: { program: script, runner: process.execPath, expectedSha256: sha(fs.readFileSync(script)), env: { M64_FAKE_MODE: 'ok-canned' } } });
    try {
      const r = await an.analyze(REC25, 7, { source: 'native', limits: { deals: 1000 } });
      wellFormed(r, 'crafted'); assert.equal(r.coverage.status, 'error'); assert.equal(r.errors[0].code, 'result-invalid');
      assert.ok(r.source.detail.rejected.problems.some((p) => p.code === 'identity-not-verified'));
      assert.deepEqual(r.actions, []);
    } finally { an.close(); }
  } finally { rm(wb); rm(dir); }
});

test('verifyResult finds tampering: record, decision point, frequencies, chart bits, translation hashes', async () => {
  const wb = tmp('m64-an-'), an = noSolver(wb);
  const failed = async (r, o) => (await an.verifyResult(r, o)).checks.filter((c) => !c.ok).map((c) => c.name);
  try {
    const pre = JSON.parse(fs.readFileSync(path.join(FI, 'precomputed-2.0-result.json'), 'utf8')), nat = JSON.parse(fs.readFileSync(path.join(FI, 'workbench-result.json'), 'utf8'));
    assert.deepEqual(await failed(pre), []); assert.deepEqual(await failed(nat), [], 'a saved native result re-verifies without the solver (translation re-derived)');
    // three verdicts: a chart result is verified (lookup repeated bit for bit); a native result without recompute is structure only
    const vp = await an.verifyResult(pre), vn = await an.verifyResult(nat);
    assert.deepEqual([vp.verdict, vp.numbersVerified, vn.verdict, vn.numbersVerified, vn.ok], ['verified', true, 'structure-verified', false, true]);
    assert.ok(vn.checks.some((c) => c.notChecked && /NOT re-checked/.test(c.name)));
    let x = JSON.parse(JSON.stringify(nat)); x.actions[1].evBB = x.actions[1].evBB + 0.01;
    assert.ok((await failed(x)).includes('EV bits recorded in reproducibility.evBits equal the shown EVs'), 'a changed native EV no longer matches its recorded bits');
    assert.equal((await an.verifyResult(x)).verdict, 'rejected');
    x = JSON.parse(JSON.stringify(pre)); x.actions[2].evBB = 0.9;
    assert.ok((await failed(x)).includes('EV bits recorded in reproducibility.evBits equal the shown EVs'));
    x = JSON.parse(JSON.stringify(pre)); x.actions[1].frequency = 0.99; x.actions[0].frequency = 0.01;
    assert.ok((await failed(x)).includes('chart frequencies and EVs bit-identical'));
    x = JSON.parse(JSON.stringify(pre)); x.input.record.players[2].holeCards = ['Ah', 'Ad'];
    assert.deepEqual(await failed(x), ['record validates'], 'the changed hole cards no longer match the recorded deal');
    x = JSON.parse(JSON.stringify(pre)); x.input.record.source.tableSeed = 6;
    assert.deepEqual(await failed(x), ['record SHA-256', 'record key', 'decision point reconstructed (HandLedger) and equal to the saved one']);
    x = JSON.parse(JSON.stringify(nat)); x.reproducibility.specSha256 = '0'.repeat(64);
    assert.ok((await failed(x)).includes('translation: spec SHA-256 re-derived'));
    x = JSON.parse(JSON.stringify(nat)); x.input.decisionPoint.potBB = 5;
    assert.ok((await failed(x)).includes('decision point reconstructed (HandLedger) and equal to the saved one'));
    x = JSON.parse(JSON.stringify(nat)); x.gtoClaim = true;
    assert.ok((await failed(x)).includes('result format and honesty rules'));
    x = JSON.parse(JSON.stringify(nat)); delete x.input.record;
    assert.deepEqual(await failed(x), ['record available']);
    assert.deepEqual(await failed(x, { record: REC25 }), [], 'the record can be given separately');
    assert.equal((await an.verifyResult(null)).ok, false);
  } finally { an.close(); rm(wb); }
});

// ------------------------------------------------------------------------------------------------ real EightMax 5.35 mwcli (Linux build)
const SKIP = REAL ? false : 'EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35';
// measured with that program (threads 2, 2048 MiB, 20,000 deals, seed 1899539349, EV seed 7, 20,000 samples)
const AT20K = { stateSha256: '7aae9b2937628123dc08142c2915fee6215bdf4b4a59d9ab83fc67421535f48a', nodeOutputSha256: 'a4e5df6019d4db1d68381d0e648becf967dbb415dc77a11968ea35f1c1f18270',
  evBits: ['bff1999999999992', '3ff90567156271e3', '40018017393edce4', '4009314382c1d366'], specCanonicalSha256: '5b5ee5379b523cbef184a8fddb332141009b26cf9a894904c6554194ce45db3a' };

test('real mwcli: native calculation of the first-integration decision, cache hit, bit-identical recomputation', { skip: SKIP }, async () => {
  const wb = tmp('m64-real-'), an = A.createAnalyzer({ root: ROOT, workBase: wb, cacheMaxEntries: 2 });
  try {
    const req = { source: 'native', limits: { deals: 20000, threads: 2, memMiB: 2048, timeoutMs: 600000 } };
    const r = await an.analyze(REC25, 7, req);
    wellFormed(r, 'native 20k');
    assert.equal(r.source.kind, 'native-calculation'); assert.equal(r.coverage.status, 'exact'); assert.equal(r.solver.identityVerified, true); assert.equal(r.solver.kind, 'linux-5.35');
    const rp = r.reproducibility;
    for (const k of ['stateSha256', 'nodeOutputSha256', 'specCanonicalSha256']) assert.equal(rp[k], AT20K[k], k);
    assert.deepEqual(rp.evBits, AT20K.evBits);
    assert.deepEqual(r.actions.map((a) => [a.id, a.engineName, a.engineToBB]), [['fold', 'Fold', 1], ['call', 'Call', 2.5], ['raise:750', 'Raise to', 7.5], ['all-in', 'All-in', 24.9]]);
    assert.equal(r.coverage.quality.influence, 'substantial'); assert.ok(r.coverage.warnings.some((w) => w.code === 'influence-substantial'));
    assert.ok(r.timing.trainMs > 0 && r.timing.nodeMs > 0 && r.timing.evMs > 0); assert.ok(r.resources.peakRssMiB > 0);
    assert.equal(DV.validate(HR.decisionPoint(RH.parseJsonl(REC25).records[0], 7), r).ok, true);
    // the same request again: the state comes from the cache, the result is the same (stable view)
    const c = await an.analyze(REC25, 7, req);
    assert.equal(c.source.detail.cacheHit, true); assert.ok(c.coverage.warnings.some((w) => w.code === 'cache-hit')); assert.equal(c.timing.trainMs, null);
    assert.equal(R.canonical(c, { stable: true }), R.canonical(r, { stable: true }));
    assert.equal(an.cache.list().length, 1);
    // auto: the charts refuse 2.5, so the native calculation runs (and says why)
    const au = await an.analyze(REC25, 7, Object.assign({}, req, { source: 'auto' }));
    assert.equal(au.source.kind, 'native-calculation'); assert.equal(au.source.detail.chartLookup.code, 'no-exact-precomputed-strategy');
    // verify with recomputation (trains again, without the cache): every hash and bit identical
    const v = await an.verifyResult(r, { recompute: true });
    assert.equal(v.ok, true, JSON.stringify(v.checks.filter((x) => !x.ok)));
    assert.deepEqual([v.verdict, v.numbersVerified], ['verified', true], 'recomputed bit for bit: the numbers are verified');
    for (const k of ['specSha256', 'stateSha256', 'nodeOutputSha256', 'evRequestSha256']) assert.ok(v.checks.some((x) => x.name === 'recomputed: ' + k + ' identical' && x.ok), k);
    // the node output is compared without its line ends (Milestone 6.4 round 7: mwcli.exe writes CRLF, the Linux build LF): a result
    // made with mwcli.exe (another raw hash, the same LF hash) is verified here; one whose LF hash differs is not; an older result
    // without nodeOutputSha256Lf is compared by its raw hash
    assert.equal(rp.nodeOutputSha256Lf, rp.nodeOutputSha256, 'the Linux build writes LF: both hashes are the same');
    const nodeCheck = (x) => x.checks.find((y) => y.name === 'recomputed: nodeOutputSha256 identical');
    const win = JSON.parse(JSON.stringify(r)); win.reproducibility.nodeOutputSha256 = 'c'.repeat(64);
    const vw = await an.verifyResult(win, { recompute: true }); assert.equal(nodeCheck(vw).ok, true); assert.match(nodeCheck(vw).detail, /^identical apart from the line ends/);
    const old = JSON.parse(JSON.stringify(r)); delete old.reproducibility.nodeOutputSha256Lf;
    const vo = await an.verifyResult(old, { recompute: true }); assert.equal(nodeCheck(vo).ok, true); assert.match(nodeCheck(vo).detail, /^byte-identical/);
    const bad = JSON.parse(JSON.stringify(r)); bad.reproducibility.nodeOutputSha256Lf = 'd'.repeat(64);
    const vb = await an.verifyResult(bad, { recompute: true }); assert.equal(nodeCheck(vb).ok, false); assert.equal(vb.ok, false); assert.notEqual(vb.verdict, 'verified');
    assert.deepEqual(leftovers(wb), []);
  } finally { an.close(); rm(wb); }
});

test('real mwcli: cancel stops the training at once; the time limit ends it; no work folder is left', { skip: SKIP }, async () => {
  const wb = tmp('m64-real-'), an = A.createAnalyzer({ root: ROOT, workBase: wb, cache: false });
  try {
    const ac = new AbortController(); let t0 = Date.now(); setTimeout(() => ac.abort(), 1500);
    const c = await an.analyze(REC25, 7, { source: 'native', limits: { deals: 5000000, threads: 2, memMiB: 2048, timeoutMs: 600000 }, signal: ac.signal });
    wellFormed(c, 'cancel'); assert.equal(c.errors[0].code, 'analysis-cancelled'); assert.ok(Date.now() - t0 < 10000, 'cancelled within 10 s (' + (Date.now() - t0) + ' ms)');
    t0 = Date.now();
    const t = await an.analyze(REC25, 7, { source: 'native', limits: { deals: 5000000, threads: 2, memMiB: 2048, timeoutMs: 3000 } });
    wellFormed(t, 'timeout'); assert.match(t.errors[0].code, /timeout/); assert.ok(Date.now() - t0 < 15000, 'ended near the limit (' + (Date.now() - t0) + ' ms)');
    assert.deepEqual(leftovers(wb), []);
  } finally { an.close(); rm(wb); }
});

test('command line (tools/solver-analysis-0370m64.cjs): exit codes 0 / 1 / 2, outputs outside the app folder only, verify-result, verify-examples', () => {
  const cp = require('node:child_process'), tool = path.join(ROOT, 'tools', 'solver-analysis-0370m64.cjs'), d = tmp('m64-cli-');
  const env = Object.assign({}, process.env, { EIGHTMAX_M64_MWCLI: '' });
  const run = (...a) => cp.spawnSync(process.execPath, [tool, ...a], { encoding: 'utf8', timeout: 300000, env });
  try {
    const h20 = path.join(HANDS, 'first-integration-bb-vs-co-open-2.0.jsonl'), h25 = path.join(HANDS, 'first-integration-bb-vs-co-open-2.5.jsonl');
    let r = run('analyze', '--hands', h20, '--hand', '1', '--action', '7', '--out', path.join(d, 'a'), '--quiet');
    assert.equal(r.status, 0, r.stderr); const res = JSON.parse(fs.readFileSync(path.join(d, 'a', 'analysis-h1-a7.json'), 'utf8')); assert.equal(res.source.kind, 'precomputed-strategy');
    r = run('analyze', h25, '1', '7', '--source', 'precomputed', '--out', path.join(d, 'b'), '--json');
    assert.equal(r.status, 1, 'unsupported is exit 1'); assert.equal(JSON.parse(r.stdout).coverage.status, 'unsupported');
    r = run('analyze', h25, '1', '7', '--source', 'precomputed', '--allow-approximation', '--out', path.join(d, 'c'), '--quiet'); assert.equal(r.status, 0, 'an approximation that was asked for is exit 0');
    // no solver: an empty --solver-folder, so the case is the same on Windows (where the bundled mwcli.exe exists) and elsewhere
    const noSolver = path.join(d, 'no-solver'); fs.mkdirSync(noSolver);
    r = run('analyze', h25, '1', '7', '--source', 'native', '--solver-folder', noSolver, '--out', path.join(d, 'e'), '--json'); assert.equal(r.status, 1, 'no solver: exit 1');
    { const e = JSON.parse(r.stdout); assert.equal(e.coverage.status, 'error'); assert.equal(e.actions.length, 0, 'no solver: no action');
      assert.ok(e.errors.some((x) => x.code === SI.CODES.notAvailable), JSON.stringify(e.errors)); }
    r = run('analyze', h25, '1', '7', '--solver-folder', 'relative', '--out', path.join(d, 'f')); assert.equal(r.status, 2, 'a relative --solver-folder is a usage error');
    for (const bad of [['analyze', h20, '1', '7', '--out', path.join(ROOT, 'tmp-cli-out')], ['analyze', h20, '9', '7', '--out', d], ['analyze', h20, '1', '7', '--deals', 'many', '--out', d],
      ['analyze', h20, '1', '7', '--source', 'gto', '--out', d], ['analyze', h20, '1', '7', '--bogus', '1'], ['nonsense'], []]) {
      r = run(...bad); assert.equal(r.status, 2, bad.join(' ') + ': ' + r.stderr); assert.match(r.stderr, /^usage: /);
    }
    assert.equal(fs.existsSync(path.join(ROOT, 'tmp-cli-out')), false, 'nothing written into the application folder');
    r = run('verify-result', path.join(d, 'a', 'analysis-h1-a7.json')); assert.equal(r.status, 0, r.stdout); assert.match(r.stdout, /^VERIFIED /m);
    // a native result without --recompute: structure only, exit 3 (its numbers are not re-checked)
    r = run('verify-result', path.join(ROOT, 'examples', 'solver-analysis', 'first-integration', 'workbench-result.json'));
    assert.equal(r.status, 3, r.stdout); assert.match(r.stdout, /^STRUCTURE VERIFIED - solver numbers NOT verified \(use --recompute\) /m); assert.match(r.stdout, /^NOT CHECKED solver numbers/m);
    const t = JSON.parse(fs.readFileSync(path.join(d, 'a', 'analysis-h1-a7.json'), 'utf8')); t.actions[0].frequency = 0.5; t.actions[1].frequency = 0.5; fs.writeFileSync(path.join(d, 't.json'), JSON.stringify(t));
    r = run('verify-result', path.join(d, 't.json')); assert.equal(r.status, 1); assert.match(r.stdout, /NOT VERIFIED/);
    r = run('batch', h20, '--out', path.join(d, 'batch'), '--quiet'); assert.equal(r.status, 0, r.stderr);
    const b = JSON.parse(fs.readFileSync(path.join(d, 'batch', 'batch.json'), 'utf8')); assert.deepEqual(b.counts, { total: 1, exact: 1, approximate: 0, unsupported: 0, error: 0, notRun: 0 });
    r = run('verify-examples', '--out', path.join(d, 'ex'));
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const v = JSON.parse(fs.readFileSync(path.join(d, 'ex', 'verify-examples.json'), 'utf8'));
    assert.equal(v.ok, true); assert.ok(v.count >= 4); assert.ok(v.results.some((x) => x.sourceKind === 'native-calculation' && x.ok && x.verdict === 'structure-verified' && x.numbersVerified === false));
    assert.ok(v.results.filter((x) => x.sourceKind !== 'native-calculation').every((x) => x.verdict === 'verified')); assert.equal(v.structureOnly, v.results.filter((x) => x.sourceKind === 'native-calculation').length);
    assert.deepEqual(require('../tools/solver-analysis-0370m64.cjs').savedResults().map((f) => path.basename(f)).sort(), v.results.map((x) => path.basename(x.file)).sort());
    // identity: with an empty --solver-folder nothing is available on any platform; without it, Windows finds the bundled mwcli.exe
    // (verified, exit 0) and other platforms have none (EIGHTMAX_M64_MWCLI cleared above, exit 1) (Milestone 6.4 round 7 on Windows)
    r = run('identity', '--solver-folder', noSolver); assert.equal(r.status, 1, r.stdout); assert.match(r.stdout, /^NOT AVAILABLE EightMax 5\.35/);
    r = run('identity');
    if (process.platform === 'win32') { assert.equal(r.status, 0, r.stdout); assert.match(r.stdout, /^VERIFIED EightMax 5\.35 build 2e68f567199245a4 - solvers\/eightmax-5\.35\/mwcli\.exe/); }
    else { assert.equal(r.status, 1, r.stdout); assert.match(r.stdout, /^NOT AVAILABLE EightMax 5\.35/); }
  } finally { rm(d); }
});
