'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.4: RELIABILITY of the offline solver analysis (Priority 6).
// Every fault of tools/solver-perf-0370m64.cjs FAULT_CASES runs through the analyzer AND the local analysis service:
// solver crash, timeout, cancellation, missing program, modified program (SHA-256), wrong build id, missing / modified chart file,
// invalid hand records (corrupt JSONL, inconsistent amounts, duplicate cards, impossible action order) and corrupted solver output
// (the fake CLI tests/fixtures/m64-fake-mwcli.cjs). For each: the error code shown is the expected one (table below, written
// independently of the tool), nothing is presented as a recommendation, the result passes its format check, the next request is
// answered (the service keeps running), no work folder or work artefact is left (and none in the application folder), no process of
// the case is left running. The real-mwcli cases (timeout and cancel of a real training) need EIGHTMAX_M64_MWCLI and skip without it.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const P = require('../tools/solver-perf-0370m64.cjs');

const ROOT = path.join(__dirname, '..');
const REAL = P.realProgram(); // the pinned Linux mwcli named by EIGHTMAX_M64_MWCLI, or on Windows the bundled mwcli.exe
// the code each fault must show (first error of the result), on both paths
const EXPECT = Object.freeze({
  'solver-crash': /^solver-crashed$/, 'solver-crash-node': /^solver-crashed$/, 'solver-timeout': /^(solver|analysis)-timeout$/, 'solver-cancel': /^analysis-cancelled$/,
  'program-missing': /^solver-not-available$/, 'program-relative': /^solver-not-available$/, 'program-modified': /^solver-sha256-mismatch$/, 'program-modified-real-copy': /^solver-sha256-mismatch$/,
  'wrong-build-id': /^solver-build-mismatch$/,
  'chart-file-missing': /^chart-file-missing$/, 'chart-file-modified': /^chart-file-hash-mismatch$/, 'chart-identity-modified': /^chart-identity-mismatch$/,
  'record-corrupt-jsonl': /^invalid-record$/, 'record-two-lines': /^invalid-record$/, 'record-inconsistent-amount': /^invalid-record$/, 'record-inconsistent-stack': /^invalid-record$/,
  'record-inconsistent-pot': /^invalid-decision-point$/, 'record-duplicate-cards': /^invalid-record$/, 'record-board-duplicates-hole-card': /^invalid-record$/,
  'record-action-order-swapped': /^invalid-record$/, 'record-wrong-first-actor': /^invalid-record$/, 'record-check-facing-bet': /^invalid-record$/, 'record-action-index': /^invalid-decision-point$/,
  'output-exit-1': /^solver-refused$/, 'output-exit-2': /^solver-usage-error$/, 'output-exit-3': /^solver-checkpoint-unreadable$/, 'output-exit-4': /^solver-save-failed$/,
  'output-corrupt-json-train': /^solver-output-corrupt$/, 'output-corrupt-json-node': /^solver-output-corrupt$/, 'output-truncated-json-node': /^solver-output-corrupt$/,
  'output-wrong-schema-node': /^solver-output-corrupt$/, 'output-nan-raw': /^solver-output-corrupt$/, 'output-nan-null': /^solver-output-corrupt$/, 'output-frequencies-sum': /^solver-output-corrupt$/,
  'output-too-large': /^solver-output-too-large$/, 'output-other-study': /^node-mismatch$/, 'output-crafted-by-test-program': /^result-invalid$/,
  'real-timeout': /^(solver|analysis)-timeout$/, 'real-cancel': /^analysis-cancelled$/,
});

test('the fault matrix covers every required fault kind and every case has an expectation', () => {
  const ids = P.FAULT_CASES.map((c) => c.id);
  assert.deepEqual(ids.slice().sort(), Object.keys(EXPECT).sort(), 'one expectation per case');
  assert.equal(new Set(ids).size, ids.length);
  for (const g of ['solver process', 'solver program', 'chart files', 'hand records', 'solver output']) assert.ok(P.FAULT_CASES.some((c) => c.group === g), g);
  for (const need of ['solver-crash', 'solver-timeout', 'solver-cancel', 'program-missing', 'program-modified', 'wrong-build-id', 'chart-file-missing', 'chart-file-modified',
    'record-corrupt-jsonl', 'record-inconsistent-amount', 'record-duplicate-cards', 'record-action-order-swapped', 'output-corrupt-json-node', 'output-nan-raw']) assert.ok(ids.includes(need), need);
});

for (const fc of P.FAULT_CASES) {
  test('fault ' + fc.id + ': ' + fc.what, { skip: fc.real && !REAL ? 'needs the real EightMax 5.35 program (EIGHTMAX_M64_MWCLI set to the pinned Linux mwcli build, or the bundled mwcli.exe on Windows)' : false, timeout: 180000 }, async () => {
    const r = await P.runFaultCase(fc, { realProgram: REAL });
    assert.equal(r.exception, undefined, String(r.exception));
    for (const layer of ['analyzer', 'service']) {
      const L = r[layer], w = fc.id + ' (' + layer + ')';
      assert.ok(L, w + ' ran'); assert.equal(L.exception, undefined, w + ': ' + L.exception);
      assert.match(String(L.code), EXPECT[fc.id], w + ': the code shown is ' + L.code + ' (' + L.message + ')');
      assert.equal(L.noRecommendation, true, w + ': nothing is presented as a recommendation');
      assert.equal(L.resultValid, true, w + ': the error result passes its format check');
      assert.equal(L.nextOk, true, w + ': the next request is answered (' + L.next + ')');
      assert.deepEqual(L.processesLeft, [], w + ': no process left');
      assert.deepEqual(L.workLeft, [], w + ': no work folder left');
      assert.deepEqual(L.appArtefacts, [], w + ': no work artefact in the application folder');
      if (fc.chart) assert.equal(L.appFolderUnchanged, true, w + ': the application folder copy is unchanged');
      if (fc.id === 'program-modified') assert.equal(L.programStarted, false, w + ': the modified program was never started');
      if (layer === 'service') { assert.equal(L.statusOk, true, w + ': GET status answers 200, not busy'); if (L.httpStatus !== undefined) assert.equal(L.httpStatus, 202, w + ': the job was accepted'); }
    }
    if (fc.id === 'solver-cancel' || fc.id === 'real-cancel') assert.equal(r.service.jobState, 'cancelled');
    assert.equal(r.ok, true);
  });
}

test('the committed fault report covers every case and every non-skipped case held', () => {
  const f = path.join(ROOT, 'reports', '0.37.0-m64', 'faults.json');
  assert.ok(fs.existsSync(f), 'reports/0.37.0-m64/faults.json exists (node tools/solver-perf-0370m64.cjs faults)');
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  assert.deepEqual(j.cases.map((c) => c.id), P.FAULT_CASES.map((c) => c.id), 'the report lists the current cases in order');
  assert.deepEqual(j.failed, []);
  for (const c of j.cases.filter((x) => !x.skipped)) for (const layer of ['analyzer', 'service']) assert.match(String(c[layer].code), EXPECT[c.id], c.id + ' ' + layer);
  const md = fs.readFileSync(path.join(ROOT, 'reports', '0.37.0-m64', 'faults.md'), 'utf8');
  for (const c of P.FAULT_CASES) assert.ok(md.includes('`' + c.id + '`'), 'faults.md lists ' + c.id);
  assert.doesNotMatch(md, /\/home\/|\/tmp\//, 'no machine paths in the report');
  assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /\/home\/|\/tmp\//, 'no machine paths in faults.json');
});

test('the committed performance report: limits kept, threads requested and used, stability, service memory over >= 50 analyses, labelled PC records', () => {
  const f = path.join(ROOT, 'reports', '0.37.0-m64', 'performance.json');
  assert.ok(fs.existsSync(f), 'reports/0.37.0-m64/performance.json exists (node tools/solver-perf-0370m64.cjs perf)');
  const text = fs.readFileSync(f, 'utf8'), p = JSON.parse(text);
  assert.equal(p.format, 'eightmax-workbench-solver-performance'); assert.equal(p.gtoClaim, false); assert.equal(p.accuracyVerified, false);
  assert.doesNotMatch(text, /\/home\/|\/tmp\//, 'no machine paths');
  assert.equal(p.solver.ok, true); assert.equal(p.solver.build, '2e68f567199245a4'); assert.equal(p.identity.allOk, true); assert.ok(p.identity.runs >= 10);
  assert.equal(p.gpu.gpuUsed, false, 'CPU only');
  assert.ok(p.training.length >= 8);
  for (const t of p.training) { assert.ok(t.threadsRequested <= 2 && t.memMiB <= 2048, t.label + ': machine limits'); assert.ok(t.ok || t.code, t.label + ': a failed run names its code'); if (t.ok) assert.ok(t.threadsUsed >= 1 && t.threadsUsed <= t.threadsRequested, t.label + ': threads used reported'); }
  for (const d of [100000, 500000, 1000000, 2000000]) assert.ok(p.training.some((t) => t.deals === d && t.ok), d + ' deals measured');
  // the shared stream trains on one thread whatever is requested; the deal stream (batch 8) uses the 2 requested; both are thread-count independent
  assert.equal(p.threading.shared.t2.threadsRequested, 2); assert.equal(p.threading.shared.t2.threadsUsed, 1); assert.equal(p.threading.shared.sameState, true);
  assert.equal(p.threading.deal8.t2.threadsUsed, 2); assert.equal(p.threading.deal8.sameState, true); assert.equal(p.threading.shared.t1.deals, 500000);
  for (const q of p.queries) { assert.equal(q.node.allOk, true); assert.equal(q.ev.allOk, true); assert.equal(q.node.outputSha256.length, 1, 'node output identical'); assert.equal(q.ev.evBits.length, 1, 'EV bits identical'); }
  assert.equal(p.chart.load.ok, true); assert.ok(p.chart.lookups.every((l) => l.exact));
  assert.equal(p.stability.runs.length, 10); assert.equal(p.stability.identical, true, 'repeated calculation: identical hashes');
  assert.ok(p.service.analyses >= 50 && p.service.jobs.length === p.service.analyses, 'service memory over >= 50 analyses');
  assert.ok(p.service.jobs.every((j) => j.status === 'exact'));
  for (const k of ['all', 'afterWarmup10', 'secondHalf']) for (const m of ['rssMiBPerAnalysis', 'rssMiBPerMinute']) assert.equal(typeof p.service.slopes[k][m].slope, 'number', k + ' ' + m);
  assert.match(p.pcRecords.label, /NOT measured in Milestone 6\.4/);
  assert.equal(p.workBaseRemoved, true);
  const md = fs.readFileSync(path.join(ROOT, 'reports', '0.37.0-m64', 'performance.md'), 'utf8');
  assert.match(md, /threads USED/); assert.match(md, /NOT measured in Milestone 6\.4/); assert.doesNotMatch(md, /\/home\/|\/tmp\//);
});

test('command line: usage errors exit 2 before anything runs; machine paths are kept out of the reports', async () => {
  const io = { out: () => {}, err: () => {} };
  assert.equal(await P.main(['bogus'], io), 2);
  assert.equal(await P.main([], io), 2, 'no verb and no --out');
  assert.equal(await P.main(['perf', '--stability-runs', 'x'], io), 2);
  assert.equal(await P.main(['--out', path.join(require('node:os').tmpdir(), 'm64-never-written'), '--service-analyses', '0'], io), 2, 'the runner form checks its numbers too');
  assert.equal(fs.existsSync(path.join(require('node:os').tmpdir(), 'm64-never-written')), false, 'nothing written on a usage error');
  const t = P.hidePaths('Refused: ' + path.join(require('node:os').tmpdir(), 'm64-fault-x', 'mwcli') + ' in ' + ROOT);
  assert.doesNotMatch(t, /\/tmp\/|\/home\//); assert.match(t, /<temp>/); assert.match(t, /<app>/);
  // an application folder inside the temporary folder is named <app> (the longer path is replaced first): the temporary folder is
  // made the parent of the application folder for this check (os.tmpdir() reads TMPDIR, TMP and TEMP on every call)
  const saved = { TMPDIR: process.env.TMPDIR, TMP: process.env.TMP, TEMP: process.env.TEMP };
  try {
    for (const k of Object.keys(saved)) process.env[k] = path.dirname(ROOT);
    assert.equal(require('node:os').tmpdir(), path.dirname(ROOT));
    assert.equal(P.hidePaths(path.join(ROOT, 'tools', 'x.cjs')).replace(/\\/g, '/'), '<app>/tools/x.cjs');
    assert.equal(P.hidePaths(path.join(path.dirname(ROOT), 'other', 'y.txt')).replace(/\\/g, '/'), '<temp>/other/y.txt');
  } finally { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
});

test.after(() => {
  assert.deepEqual(P.scanProcesses('m64-fault-').map((p) => p.pid), [], 'no fault-test process is left running');
});

// found by the first Milestone 6.4 release run (run 48938363920, option N): the release ZIP's file times were later than the start of the
// tests, so the eight example states of Milestone 6.3 (examples/engine-fixtures/**/*.state) counted as work artefacts of every case. A case
// now compares the application folder with a list taken before it.
test('work artefacts: a release file with a file time in the future is not one; a new or changed artefact still is', () => {
  const os = require('node:os'), root = fs.mkdtempSync(path.join(os.tmpdir(), 'm64-artefacts-'));
  try {
    const shipped = path.join(root, 'examples', 'engine-fixtures', 'strategies', '5.25', 'states');
    fs.mkdirSync(shipped, { recursive: true });
    const a = path.join(shipped, 'known-akq-river.state'), b = path.join(shipped, 'icm6-bb-call-small.state');
    fs.writeFileSync(a, 'shipped a'); fs.writeFileSync(b, 'shipped b');
    const future = new Date(Date.now() + 6 * 3600e3); fs.utimesSync(a, future, future); fs.utimesSync(b, future, future);
    const t0 = Date.now(), before = P.appSnapshot(root);
    assert.deepEqual([...before.keys()].sort(), [path.join('examples', 'engine-fixtures', 'strategies', '5.25', 'states', 'icm6-bb-call-small.state'), path.join('examples', 'engine-fixtures', 'strategies', '5.25', 'states', 'known-akq-river.state')]);
    assert.deepEqual(P.appArtefacts(root, t0, before), [], 'nothing changed: no artefact');
    assert.equal(P.appArtefacts(root, t0).length, 2, 'by the clock alone the two shipped files would be reported (the defect)');
    fs.mkdirSync(path.join(root, 'job-1-abc')); fs.writeFileSync(path.join(root, 'left.state'), 'x');
    fs.writeFileSync(b, 'changed by a case'); fs.utimesSync(b, future, new Date(future.getTime() + 5000));
    assert.deepEqual(P.appArtefacts(root, t0, before).sort(), [path.join('examples', 'engine-fixtures', 'strategies', '5.25', 'states', 'icm6-bb-call-small.state'), 'job-1-abc', 'left.state'].sort());
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

// the same defect through a real case: runFaultCase checks a folder holding a shipped state dated 6 hours ahead (a folder of the test,
// not the application folder, which other test files read at the same time) and reports no artefact
test('work artefacts: a fault case does not report a shipped state dated in the future', { timeout: 120000 }, async () => {
  const os = require('node:os'), root = fs.mkdtempSync(path.join(os.tmpdir(), 'm64-artefact-root-'));
  try {
    const shipped = path.join(root, 'examples', 'engine-fixtures', 'strategies', '5.25', 'states', 'known-akq-river.state');
    fs.mkdirSync(path.dirname(shipped), { recursive: true }); fs.writeFileSync(shipped, 'shipped');
    const future = new Date(Date.now() + 6 * 3600e3); fs.utimesSync(shipped, future, future);
    const fc = P.FAULT_CASES.find((c) => c.id === 'record-two-lines'); assert.ok(fc);
    const r = await P.runFaultCase(fc, { artefactRoot: root });
    assert.equal(r.exception, undefined, String(r.exception));
    for (const layer of ['analyzer', 'service']) assert.deepEqual(r[layer].appArtefacts, [], layer + ': the shipped state is not a work artefact');
    assert.equal(r.ok, true, 'the case holds');
    assert.ok(fs.existsSync(shipped), 'the shipped file is untouched');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
