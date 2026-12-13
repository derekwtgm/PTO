'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.5 (package C): the 134-cell before/after tool tools/solver-coverage-0370m65.cjs.
//  - routing of the 6.4 cells (preflop-mccfr, mw-mccfr-postflop, hu-dcfr NOT RUN), profiles, usable rule;
//  - runCells with a FAKE analyzer (no engine): the retry ladder, heads-up rows NOT RUN, the labelled hu-mw-fallback row, resume;
//  - the report against a PC file fixture (before / after per street, transitions, record keys);
//  - fix pass: the two usable columns (C-R2), the trainings of every attempt incl. a refused one (C-R3), --gate, --run-hu with an engine
//    that lists huSolver (fake analyzer, and end to end through the engine manager with fake-hu.sh) (C-R9);
//  - REAL engine (skipped without EIGHTMAX_M65_MWCLI + EIGHTMAX_M65_MWCLI_SHA256): one preflop cell at the 6.4 settings.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SC = require('../tools/solver-coverage-0370m65.cjs'), C64 = require('../tools/solver-coverage-0370m64.cjs');
const RHT = require('../tools/record-hands-0370m64.cjs'), HR = require('../src/hand-replay.js');
const NO36 = process.env.EIGHTMAX_M65_MWCLI && process.env.EIGHTMAX_M65_MWCLI_SHA256 ? false : 'EIGHTMAX_M65_MWCLI + EIGHTMAX_M65_MWCLI_SHA256 (a 5.36 mwcli) not set';
const BY = new Map(C64.buildMatrix().cells.map((c) => [c.id, c]));
const dpOf = (id) => { const r = RHT.runScenario(BY.get(id).script); return HR.decisionPoint(r.record, r.summary.heroActionIndex); };
const keyOf = (id) => RHT.runScenario(BY.get(id).script).summary.recordKey;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'm65-sc-'));
const PRE = 'A:t8:25bb:BTN:first-in', MW = 'B:t8:25bb:flop:multiway:first', HU = 'B:t8:25bb:flop:single-raised:first';

/** A fake linked analyzer: v2-shaped results from a script of (id -> [result per call]). */
function fakeAnalyzer(script) {
  const calls = [];
  return { calls, analyze: async (rec, k, o) => { calls.push({ label: rec.label || null, k, o }); const q = script.shift(); return q(o); } };
}
const okResult = (o) => ({ resultClass: 'approximate', route: o.huFallback ? 'mw-mccfr-postflop' : 'x', rootStreet: 'flop', actions: [{ id: 'check', kind: 'check', toChips: 0, frequency: 0.6, evBB: 1.2345, evStatus: 'completed' }, { id: 'bet:50', kind: 'bet', toChips: 50, frequency: 0.4, evBB: 1.1, evStatus: 'completed' }],
  errors: [], source: { kind: 'native-calculation' }, coverage: { warnings: [{ code: 'model-assumption' }, { code: 'model-assumption' }], quality: { qualityClass: 'approximate', checks: [{ id: 'row-trained', status: 'PASS', measured: { average: [0.6, 0.4] } }, { id: 'ev-ci95', status: 'PASS', measured: 0.01, threshold: 0.05 }], visited: true, rowFound: true } },
  linked: { stages: [{ index: 0, street: 'preflop', route: 'preflop-mccfr', trainingDeals: (o.budgets || {}).preflop || 500000, rangeFallbackMaxShare: 0.01, measurements: { wallSeconds: 1, peakRssMiB: 100 } }] }, reproducibility: { specSha256: 'a'.repeat(64) }, timing: { totalMs: 5 }, resources: { threadsUsed: 1, peakRssMiB: 100 }, gtoClaim: false, accuracyVerified: false });
const refused = (code) => () => ({ resultClass: 'insufficiently-trained', actions: [], errors: [{ code, message: 'the hero hand has no stored row' }], source: { kind: 'none', detail: { withheld: { actions: [{}, {}] } } }, coverage: { warnings: [], quality: { visited: true, rowFound: false } }, linked: { stages: [] }, gtoClaim: false, accuracyVerified: false });

test('M6.5 C 134: exports, profiles, limits, the route of a decision', () => {
  assert.ok(Object.isFrozen(SC));
  assert.deepEqual(Object.keys(SC.PROFILES), ['m64', 'm65-default']);
  assert.deepEqual(SC.PROFILES.m64.ladder, [20000, 100000]); assert.deepEqual(SC.PROFILES['m65-default'].ladder, ['defaults']);
  assert.equal(SC.PROFILES.m64.memMiB, 1024); assert.equal(SC.PROFILES['m65-default'].memMiB, 2048);
  assert.deepEqual(SC.LIMITS, { threads: 1, memMiB: 1024, evSamples: 2000, evSeed: 7, timeoutMs: 1200000 });
  assert.deepEqual(SC.BUDGET_CODES, ['no-strategy-row', 'strategy-not-trained', 'insufficiently-trained']);
  assert.deepEqual(SC.routeFor(dpOf(PRE)), { route: 'preflop-mccfr', live: 3 }, 'BTN first in: BTN and the blinds not folded');
  assert.deepEqual(SC.routeFor(dpOf(MW)), { route: 'mw-mccfr-postflop', live: 3 });
  assert.deepEqual(SC.routeFor(dpOf(HU)), { route: 'hu-dcfr', live: 2 });
});

test('M6.5 C 134: usable = actions, no errors, class approximate / exact / precomputed', () => {
  assert.equal(SC.usableOf(okResult({})), true);
  assert.equal(SC.usableOf(refused('insufficiently-trained')()), false);
  assert.equal(SC.usableOf(Object.assign(okResult({}), { errors: [{ code: 'x' }] })), false);
  assert.equal(SC.usableOf(Object.assign(okResult({}), { resultClass: 'insufficiently-trained' })), false);
  assert.equal(SC.usableOf(null), false);
});

test('M6.5 C 134: runCells with a fake analyzer - retry at 100,000 on a budget refusal, heads-up NOT RUN, labelled fallback row, resume', async () => {
  const dir = tmp(), out = path.join(dir, 'run.jsonl');
  try {
    const fa = fakeAnalyzer([refused('insufficiently-trained'), okResult, okResult, okResult]);
    const n = await SC.runCells(BY, [PRE, MW, HU, 'no:such:cell'], { profile: 'm64', analyzer: fa, engine: { huSolver: false }, huMwFallback: true, out });
    assert.equal(n, 3);
    const rows = SC.readJsonl(out);
    assert.deepEqual(rows.map((r) => [r.id, r.rowKind, r.ran]), [[PRE, 'route', true], [MW, 'route', true], [HU, 'route', false], [HU, 'hu-mw-fallback', true], ['no:such:cell', 'route', false]]);
    assert.deepEqual(rows[0].attempts.map((a) => [a.budget, a.resultClass]), [[20000, 'insufficiently-trained'], [100000, 'approximate']]);
    assert.deepEqual(fa.calls[0].o.budgets, { preflop: 20000, flop: 20000, turn: 20000, river: 20000 }); assert.deepEqual(fa.calls[1].o.budgets, { preflop: 100000, flop: 100000, turn: 100000, river: 100000 });
    for (const c of fa.calls) { assert.equal(c.o.qualityGate, 'record'); assert.equal(c.o.source, 'native'); assert.equal(c.o.limits.threads, 1); assert.equal(c.o.limits.memMiB, 1024, 'the m64 profile'); assert.equal(c.o.limits.evSamples, 2000); assert.equal(c.o.limits.evSeed, 7); }
    assert.equal(fa.calls[3].o.huFallback, 'mw-mccfr'); assert.equal(fa.calls[2].o.huFallback, undefined);
    assert.match(rows[2].reason, /^NOT RUN: heads-up postflop \(hu-dcfr route\)/); assert.match(rows[3].label, /NOT the hu-dcfr route/);
    assert.equal(rows[1].usable, true); assert.equal(rows[1].quality.qualityClass, 'approximate'); assert.equal(rows[1].quality.checks[0].measured, null, 'objects are not copied as measured values');
    assert.deepEqual(rows[1].warnings, ['model-assumption']); assert.equal(rows[1].actions[0].evBB, 1.235);
    assert.equal(rows[1].recordKey, keyOf(MW), 'the record key of the 6.4 script');
    // resume: nothing is run again; --run-hu without the engine verb is still NOT RUN
    const fb = fakeAnalyzer([]);
    assert.equal(await SC.runCells(BY, [PRE, MW, HU], { profile: 'm64', analyzer: fb, engine: { huSolver: false }, huMwFallback: true, out }), 0);
    assert.equal(fb.calls.length, 0); assert.equal(SC.readJsonl(out).length, 5);
    const out2 = path.join(dir, 'hu.jsonl');
    await SC.runCells(BY, [HU], { profile: 'm64', analyzer: fakeAnalyzer([]), engine: { huSolver: false }, runHu: true, out: out2 });
    assert.match(SC.readJsonl(out2)[0].reason, /does not list capabilities\.huSolver/);
    // the 6.5 default profile: one attempt with the analyzer's default budgets, no retry
    const fc = fakeAnalyzer([refused('insufficiently-trained')]), out3 = path.join(dir, 'd.jsonl');
    await SC.runCells(BY, [PRE], { profile: 'm65-default', analyzer: fc, engine: {}, out: out3 });
    assert.equal(fc.calls.length, 1); assert.equal(fc.calls[0].o.budgets, undefined); assert.equal(fc.calls[0].o.limits.memMiB, 2048); assert.equal(SC.readJsonl(out3)[0].attempts.length, 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.5 C 134: report against a PC file - before / after per street, transitions, NOT RUN reasons, record keys, markdown', () => {
  const pc = { machine: { cpuModel: 'PC', platform: 'win32' }, cells: [{ id: PRE, street: 'preflop', recordKey: keyOf(PRE) }, { id: MW, street: 'flop', recordKey: keyOf(MW) }, { id: HU, street: 'flop', recordKey: 'other' }],
    native: { settings: { deals: 20000, maxDeals: 100000 }, identity: { kind: 'windows-5.35', build: '2e68f567199245a4' }, cells: [
      { id: PRE, ran: true, status: 'exact', recommendation: true, validatorOk: true, errors: [], deals: 20000, hashes: { specSha256: 'a'.repeat(64) } },
      { id: MW, ran: true, status: 'error', errors: ['strategy-not-trained'], deals: 100000 }, { id: HU, ran: true, status: 'exact', recommendation: true, validatorOk: true, errors: [] }] } };
  const b = SC.beforeFromPc(pc); assert.equal(b.rows.get(PRE).usable, true); assert.equal(b.rows.get(MW).usable, false); assert.equal(b.rows.get(MW).error, 'strategy-not-trained');
  const lines = [
    { profile: 'm64', rowKind: 'route', id: PRE, street: 'preflop', route: 'preflop-mccfr', ran: true, usable: true, resultClass: 'approximate', recordKey: keyOf(PRE), attempts: [{ budget: 20000, wallMs: 800 }], quality: { qualityClass: 'insufficiently-trained' }, specSha256: 'a'.repeat(64) },
    { profile: 'm64', rowKind: 'route', id: MW, street: 'flop', route: 'mw-mccfr-postflop', ran: true, usable: true, resultClass: 'approximate', recordKey: keyOf(MW), attempts: [{ budget: 20000, wallMs: 1000 }, { budget: 100000, wallMs: 7000 }], quality: { qualityClass: 'approximate' } },
    { profile: 'm64', rowKind: 'route', id: HU, street: 'flop', route: 'hu-dcfr', ran: false, reason: 'NOT RUN: heads-up', recordKey: keyOf(HU) },
  ];
  const rep = SC.buildReport(lines, b, { pcFile: 'pc.json' }), P = rep.profiles.m64;
  assert.equal(rep.gtoClaim, false); assert.equal(rep.accuracyVerified, false);
  assert.deepEqual(rep.before.total, { cells: 3, usable: 2 }); assert.equal(rep.before.perStreet.flop.usable, 1);
  assert.deepEqual(P.total, { cells: 3, ran: 2, usable: 2, usableWithQuality: 2, notRun: 1 }); assert.equal(P.retries, 1); assert.equal(P.analysisWallSeconds, 8.8); assert.equal(P.wallSeconds, undefined, 'C-R11: labelled analysis wall time');
  assert.equal(P.total.usableWithQuality, 2); assert.equal(P.gate, 'record');
  assert.deepEqual(P.perStreet.flop.byOutcome, { 'usable (approximate, quality checks pass)': 1 }); assert.equal(P.perStreet.flop.notRun, 1);
  assert.deepEqual(P.transition, { 'usable (6.4 PC) -> usable (6.5 Linux)': 1, 'not usable (6.4 PC) -> usable (6.5 Linux)': 1, 'usable (6.4 PC) -> NOT RUN (6.5 Linux)': 1 });
  assert.deepEqual(P.preflopSpecSha256SameAsPc, { compared: 1, same: 1 }); assert.deepEqual(P.recordKeyDifferences, [HU]);
  assert.deepEqual(rep.problems, [{ id: HU, problem: 'record key differs from the PC file' }]);
  assert.deepEqual(P.qualityClass, { 'insufficiently-trained': 1, approximate: 1 }); assert.deepEqual(P.notRunReasons, { 'NOT RUN: heads-up': 1 });
  // an enforce refusal (result class and error code both insufficiently-trained) is labelled once; another error keeps its code
  const enf = SC.buildReport([{ profile: 'm64', rowKind: 'route', id: PRE, street: 'preflop', route: 'preflop-mccfr', ran: true, usable: false, resultClass: 'insufficiently-trained', error: 'insufficiently-trained', attempts: [] },
    { profile: 'm64', rowKind: 'route', id: MW, street: 'flop', route: 'mw-mccfr-postflop', ran: true, usable: false, resultClass: 'error', error: 'no-strategy-row', attempts: [] }], null, {}).profiles.m64;
  assert.deepEqual(enf.perStreet.preflop.byOutcome, { 'insufficiently-trained': 1 }); assert.deepEqual(enf.perStreet.flop.byOutcome, { 'error no-strategy-row': 1 });
  const md = SC.renderMarkdown(rep); assert.match(md, /\| flop \| 2 \| 1 \/ 2 \| 1 \| 1 \| 1 \| 1 \|/); assert.match(md, /analysis wall time 8\.8 s/); assert.match(md, /usable with quality checks/); assert.match(md, /STATED difference/); assert.ok(/^[\x00-\x7f]*$/.test(md));
});

test('M6.5 C 134: command line - usage errors (exit 2) and the report-only mode', async () => {
  const sink = () => { const b = []; return { f: (t) => b.push(String(t)), text: () => b.join('') }; };
  for (const args of [[], ['--out', '/tmp/x.jsonl', '--profile', 'nope'], ['--out', path.join(ROOT, 'x.jsonl')], ['--out', '/tmp/x.jsonl', '--limit', '-1'], ['--bogus']]) {
    const e = sink(); assert.equal(await SC.main(args, { out: () => {}, err: e.f }), 2, args.join(' ')); assert.match(e.text(), /^usage: /);
  }
  const dir = tmp();
  try {
    const out = path.join(dir, 'r.jsonl'); fs.writeFileSync(out, JSON.stringify({ profile: 'm64', rowKind: 'route', id: PRE, street: 'preflop', route: 'preflop-mccfr', ran: true, usable: true, resultClass: 'approximate', attempts: [{ budget: 20000, wallMs: 1 }], quality: { qualityClass: 'approximate' } }) + '\n');
    const o = sink(), rp = path.join(dir, 'rep.json');
    assert.equal(await SC.main(['--out', out, '--report-only', '--report', rp, '--md', path.join(dir, 'r.md')], { out: o.f, err: () => {} }), 0);
    assert.match(o.text(), /^RESULT: PASS 134-cell sample \(m64\): 1 usable \(package T rule\), 1 usable with quality checks, of 1 run, 0 NOT RUN/);
    assert.equal(JSON.parse(fs.readFileSync(rp, 'utf8')).format, 'eightmax-workbench-solver-coverage-m65');
    assert.equal(JSON.parse(fs.readFileSync(rp, 'utf8')).engine, null, 'the rows do not carry the engine');
    // --engine-of: the engine block of an earlier report of the same run (a report rebuilt from merged rows keeps its engine)
    const eng = { engineId: 'x', version: '5.36', build: 'ef359583d4288fdc', programSha256: 'a'.repeat(64), huSolver: false, label: null };
    const ep = path.join(dir, 'earlier.json'), rp2 = path.join(dir, 'rep2.json'), md2 = path.join(dir, 'r2.md'); fs.writeFileSync(ep, JSON.stringify({ engine: eng }));
    assert.equal(await SC.main(['--out', out, '--report-only', '--engine-of', ep, '--report', rp2, '--md', md2], { out: () => {}, err: () => {} }), 0);
    assert.deepEqual(JSON.parse(fs.readFileSync(rp2, 'utf8')).engine, eng);
    assert.match(fs.readFileSync(md2, 'utf8'), /After: EightMax 5\.36 build `ef359583d4288fdc`/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.5 C 134: REAL 5.36 - one preflop cell at the 6.4 settings (20,000 deals, 1 thread, 1024 MiB)', { skip: NO36, timeout: 600000 }, async () => {
  const EM = require('../analysis/engine-manager.cjs'), LA = require('../analysis/linked-analyzer.cjs');
  const dir = tmp(), data = path.join(dir, 'data'), work = path.join(dir, 'work'); fs.mkdirSync(data); fs.mkdirSync(work);
  try {
    const mgr = EM.createManager({ root: ROOT, dataDir: data, workBase: work, env: process.env }), an = LA.createLinkedAnalyzer({ engineManager: mgr, root: ROOT, workBase: work });
    const out = path.join(dir, 'r.jsonl');
    try { await SC.runCells(BY, [PRE], { profile: 'm64', analyzer: an, engine: { huSolver: false }, out }); } finally { an.close(); }
    const [r] = SC.readJsonl(out);
    assert.equal(r.ran, true); assert.equal(r.route, 'preflop-mccfr'); assert.equal(r.usable, true, JSON.stringify(r.errors)); assert.equal(r.attempts[0].budget, 20000);
    assert.equal(r.gtoClaim, false); assert.equal(r.accuracyVerified, false); assert.ok(r.quality.checks.length > 0); assert.ok(r.actions.length > 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.5 C 134 fix pass: two usable columns, the trainings of every attempt (a refused one too), --gate, --run-hu with huSolver', async () => {
  // C-R2: usable with quality checks = usable and no quality-check-failed warning (record gate), or the enforce result itself
  assert.equal(SC.usableWithQualityOf(okResult({})), true);
  assert.equal(SC.usableWithQualityOf(Object.assign(okResult({}), { coverage: { warnings: [{ code: 'quality-check-failed' }], quality: {} } })), false);
  assert.equal(SC.usableWithQualityOf({ usable: true, warnings: ['model-assumption', 'quality-check-failed'] }), false, 'a JSONL row');
  assert.equal(SC.usableWithQualityOf({ usable: true, warnings: ['model-assumption'] }), true); assert.equal(SC.usableWithQualityOf({ usable: false, warnings: [] }), false); assert.equal(SC.usableWithQualityOf(null), false);
  const dir = tmp();
  try {
    // C-R3: the analyzer reports its trainings through onEngineOutputs; a refused one (the table limit) keeps deals reached, rows, table MiB
    const limited = { ok: false, code: 'solver-training-incomplete', stage: 0, street: 'preflop', info: { limitReached: true, trainingDeals: 379063, rows: 16777206, tableMiB: 1711.126, processPeakRssMiB: 1760.4 } };
    const fa = { calls: [], analyze: async (rec, k, o) => { fa.calls.push(o); o.onEngineOutputs('train', limited); return { resultClass: 'error', actions: [], errors: [{ code: 'solver-training-incomplete', message: 'Training failed: mwcli reached its table limit before the requested deals' }], source: { kind: 'none' }, coverage: { warnings: [], quality: {} }, linked: { stages: [] }, gtoClaim: false, accuracyVerified: false }; } };
    const out = path.join(dir, 'lim.jsonl');
    await SC.runCells(BY, [PRE], { profile: 'm65-default', gate: 'enforce', analyzer: fa, engine: {}, out });
    assert.equal(fa.calls[0].qualityGate, 'enforce'); assert.equal(typeof fa.calls[0].onEngineOutputs, 'function');
    const [row] = SC.readJsonl(out);
    assert.deepEqual(row.trainings, [{ stage: 0, street: 'preflop', ok: false, code: 'solver-training-incomplete', dealsRequested: null, dealsReached: 379063, limitReached: true, rows: 16777206, states: null, tableMiB: 1711.126, peakRssMiB: 1760.4, wallSeconds: null }]);
    assert.deepEqual(row.attempts[0].trainings, row.trainings); assert.equal(row.usableWithQuality, false);
    const rep = SC.buildReport(SC.readJsonl(out), null, {}), P = rep.profiles['m65-default'];
    assert.equal(P.trainingsRefused.length, 1); assert.equal(P.trainingsRefused[0].id, PRE); assert.equal(P.trainingsRefused[0].dealsReached, 379063);
    assert.match(SC.renderMarkdown(rep), /\| `A:t8:25bb:BTN:first-in` \| defaults \| 0 preflop \| solver-training-incomplete \| null \| 379063 \| true \| 16777206 \| 1711\.126 \| 1760\.4 \|/);
    // C-R9: --run-hu with an engine that lists huSolver: the hu-dcfr row is RUN through the analyzer (no huFallback), not NOT RUN
    const fh = fakeAnalyzer([okResult]), out2 = path.join(dir, 'hu.jsonl');
    assert.equal(await SC.runCells(BY, [HU], { profile: 'm64', analyzer: fh, engine: { huSolver: true }, runHu: true, out: out2 }), 1);
    assert.equal(fh.calls.length, 1); assert.equal(fh.calls[0].o.huFallback, undefined); assert.equal(fh.calls[0].o.qualityGate, 'record');
    const [h] = SC.readJsonl(out2); assert.equal(h.ran, true); assert.equal(h.rowKind, 'route'); assert.equal(h.route, 'hu-dcfr'); assert.equal(h.usable, true);
    assert.throws(() => SC.parseArgs(['--out', '/tmp/x.jsonl', '--gate', 'strict']), /--gate record\|enforce/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.5 C 134 fix pass: --run-hu end to end through the engine manager with fake-hu.sh (lists huSolver): the hu-dcfr row is run and its refusal recorded', { skip: process.platform === 'win32' ? 'the fake engines are /bin/sh scripts' : false, timeout: 300000 }, async () => {
  const fake = path.join(ROOT, 'tests/fixtures/m65/fake-engines/fake-hu.sh'), crypto = require('node:crypto');
  const dir = tmp(), out = path.join(dir, 'hu.jsonl'), keep = { a: process.env.EIGHTMAX_M65_MWCLI, b: process.env.EIGHTMAX_M65_MWCLI_SHA256 };
  process.env.EIGHTMAX_M65_MWCLI = fake; process.env.EIGHTMAX_M65_MWCLI_SHA256 = crypto.createHash('sha256').update(fs.readFileSync(fake)).digest('hex');
  try {
    const o = [], code = await SC.main(['--out', out, '--ids', HU, '--run-hu', '--data', path.join(dir, 'data'), '--report', path.join(dir, 'r.json'), '--quiet'], { out: (t) => o.push(t), err: () => {} });
    assert.equal(code, 0, o.join(''));
    const [r] = SC.readJsonl(out);
    // fake-hu.sh answers only the heads-up verbs of one recorded river cfg: the linked chain's stage-0 training is refused (exit 2)
    assert.equal(r.ran, true, 'the hu-dcfr row was run (capabilities.huSolver listed), not NOT RUN'); assert.equal(r.route, 'hu-dcfr'); assert.equal(r.usable, false);
    console.log('# fake-hu.sh hu-dcfr row: ' + r.resultClass + ' ' + r.error + ' ' + r.errorMessage);
    assert.ok(r.error, 'the refusal is recorded'); assert.ok(!SC.BUDGET_CODES.includes(r.error)); assert.equal(r.attempts.length, 1, 'an engine refusal is not a budget refusal: no retry');
    assert.equal(r.attempts[0].trainings.length, 1); assert.equal(r.attempts[0].trainings[0].ok, false);
    const rep = JSON.parse(fs.readFileSync(path.join(dir, 'r.json'), 'utf8')); assert.equal(rep.engine.huSolver, true); assert.equal(rep.engine.build, '536fa4e000000001');
  } finally {
    if (keep.a === undefined) delete process.env.EIGHTMAX_M65_MWCLI; else process.env.EIGHTMAX_M65_MWCLI = keep.a;
    if (keep.b === undefined) delete process.env.EIGHTMAX_M65_MWCLI_SHA256; else process.env.EIGHTMAX_M65_MWCLI_SHA256 = keep.b;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
