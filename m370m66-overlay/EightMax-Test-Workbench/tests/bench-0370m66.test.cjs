'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.6 (package B, design section 6): the benchmark tools.
//  - the unseen validation set (tools/bench-unseen-0370m66.cjs, tests/fixtures/m66/bench/unseen-set-0370m66.json): rebuilt byte for byte,
//    >= 60 decisions, quotas by format and street (8-max tournaments first and largest), one decision per hand, every decision replays,
//    exclusion rules E1-E3 against both matrices, the tournament default blinds; the draw on synthetic candidates (order, shortfall);
//  - per-cell fields (tools/bench-row-0370m66.cjs) and the B1 options of the 6.5 tools (solver-coverage --set-file, --ev-time-budget-s;
//    decisions62 passes the EV options to the preflop-rooted study ONLY when given, so a B0 request keeps its 6.5 options);
//    stability --set-file / --subset / --shard;
//  - the merge / report (tools/bench-report-0370m66.cjs): classes, produced includes quality-approved, abstracted separate, missing
//    entries counted as not run, targets shown with the measured value and never as a pass;
//  - the CI glue (tools/bench-ci-0370m66.cjs): request validation (the drafts are valid; bad values refused), matrix, shard split equal
//    to the tools' rule, merge (last line wins), the shard-time estimate, the TAP judgement (a skipped required test is not a pass);
//  - the workflow drafts (ci-drafts/m66-bench.yml, ci-drafts/m66-q537.yml): job limits, the results branches, write only in merge.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const U = require('../tools/bench-unseen-0370m66.cjs'), BR = require('../tools/bench-row-0370m66.cjs'), REP = require('../tools/bench-report-0370m66.cjs'), CI = require('../tools/bench-ci-0370m66.cjs');
const SC = require('../tools/solver-coverage-0370m65.cjs'), D = require('../tools/decisions62-0370m65.cjs'), ST = require('../tools/stability-0370m66.cjs');
const HR = require('../src/hand-replay.js');
const SET = path.join(ROOT, U.DEFAULT_SET);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'm66-bench-'));

// ------------------------------------------------------------------------------------------------------------- unseen set
test('M6.6 B unseen set: the committed set is rebuilt byte for byte; >= 60 decisions; quotas; one per hand; replay; exclusions; blinds', () => {
  const text = fs.readFileSync(SET, 'utf8'), doc = U.loadSet(SET);
  assert.equal(U.serialise(U.buildSet({ seed: doc.seed })), text, 'the set rebuilds byte for byte from its sources and seed');
  assert.equal(doc.seed, U.DEFAULT_SEED);
  assert.ok(doc.total >= 60 && doc.decisions.length === doc.total);
  assert.deepEqual(doc.byStreet, { river: 16, turn: 16, flop: 16, preflop: 16 });
  assert.deepEqual(doc.byFormat, { 'tournament-8max': 36, 'tournament-6max': 12, 'cash-8max': 8, 'cash-6max': 8 });
  assert.equal(doc.decisions[0].format, 'tournament-8max', '8-max tournaments are drawn first');
  for (const s of doc.strata) assert.equal(s.shortfall, 0, s.format + ' ' + s.street);
  const hands = new Set(doc.decisions.map((d) => d.source + '|' + d.recordKey)); assert.equal(hands.size, doc.total, 'at most one decision per hand');
  // E1: no source is named by the tools of the 134/62 sets; every source is listed with its SHA-256
  const banned = U.excludedSources();
  for (const s of doc.sources) { assert.match(s.sha256, /^[0-9a-f]{64}$/); if (s.path) assert.ok(!banned.some((b) => b.endsWith(path.basename(s.path))), s.path); }
  // E2 / E3 against both matrices
  const ex = U.matrixExclusions();
  for (const d of doc.decisions) {
    const dp = HR.decisionPoint(d.record, d.actionIndex);
    assert.equal(dp.ok, true, d.id + ' replays'); assert.equal(dp.street, d.street, d.id);
    assert.ok(!ex.recordKeys.has(d.recordKey), d.id + ' E2'); assert.ok(!ex.spotKeys.has(U.spotKey(dp).key), d.id + ' E3');
    assert.equal(U.spotKey(dp).key, d.spotKey);
    if (d.format.startsWith('tournament-')) assert.deepEqual([d.blinds.sb, d.blinds.bb, d.blinds.ante], [50, 100, 10], d.id + ' tournament default SB 0.5 / BB 1 / ante 0.1');
    if (d.format === 'tournament-8max') assert.equal(d.startingPotBB, 2.3, d.id + ' starting pot 2.3 BB');
    if (d.format.startsWith('cash-')) assert.equal(d.blinds.ante, 0);
  }
  assert.ok(ex.counts.m64 === 1034 && ex.counts.m65 === 2776 && ex.counts.failed === 0, JSON.stringify(ex.counts));
  // the cells handed to the benchmark tools
  const cells = U.cellsOfSet(doc); assert.equal(cells.size, doc.total); const c = cells.get(doc.decisions[0].id);
  assert.equal(c.payoff, 'chip'); assert.equal(c.set, 'unseen'); assert.equal(typeof c.record, 'object');
});

test('M6.6 B unseen set: a changed recordLine is refused; the draw on synthetic candidates (hash order, one per hand, shortfall)', () => {
  const d = tmp();
  try {
    const doc = JSON.parse(fs.readFileSync(SET, 'utf8')); doc.decisions[3].recordLine = doc.decisions[3].recordLine.replace('"hand":', '"hand" :');
    fs.writeFileSync(path.join(d, 's.json'), JSON.stringify(doc)); assert.throws(() => U.loadSet(path.join(d, 's.json')), /recordSha256/);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
  const cand = [];
  for (let h = 0; h < 6; h++) for (const street of ['preflop', 'flop']) cand.push({ source: 's', format: 'tournament-8max', street, recordKey: 'k' + h, hand: h, actionIndex: street === 'flop' ? 9 : 2 });
  const q = { 'tournament-8max': { preflop: 4, flop: 3, turn: 1, river: 0 } };
  const a = U.draw(cand, 1, q), b = U.draw(cand, 1, q), c = U.draw(cand, 2, q);
  assert.deepEqual(a.picked.map((x) => x.recordKey + x.street), b.picked.map((x) => x.recordKey + x.street), 'same seed, same draw');
  assert.notDeepEqual(a.picked.map((x) => x.recordKey + x.street), c.picked.map((x) => x.recordKey + x.street), 'another seed, another draw');
  const st = Object.fromEntries(a.strata.map((s) => [s.street, s]));
  assert.equal(st.flop.drawn, 3, 'flop first (rarer streets first)'); assert.equal(st.preflop.drawn, 3, 'only 3 hands left for preflop'); assert.equal(st.preflop.shortfall, 1); assert.equal(st.turn.shortfall, 1);
  assert.equal(new Set(a.picked.map((x) => x.recordKey)).size, a.picked.length, 'one decision per hand');
  const sorted = a.picked.filter((x) => x.street === 'flop').map((x) => x.drawHash); assert.deepEqual(sorted, sorted.slice().sort(), 'hash order');
});

test('M6.6 B unseen set: spotKey leaves cards out and keeps the line', () => {
  const doc = U.loadSet(SET), d = doc.decisions.find((x) => x.street === 'flop');
  const r1 = d.record, r2 = JSON.parse(JSON.stringify(r1));
  const dp1 = HR.decisionPoint(r1, d.actionIndex), k1 = U.spotKey(dp1);
  // other hole cards / board: rebuild the dp with modified cards (the line and stacks stay)
  const dp2 = JSON.parse(JSON.stringify(dp1)); dp2.board = ['2c', '3d', '4h']; dp2.hero.cards = ['As', 'Ad'];
  assert.equal(U.spotKey(dp2).key, k1.key);
  const dp3 = JSON.parse(JSON.stringify(dp1)); dp3.history[0].to = (dp3.history[0].to || 0) + 100; dp3.history[0].type = 'raise';
  assert.notEqual(U.spotKey(dp3).key, k1.key);
  assert.equal(r2.hand, r1.hand);
});

// ------------------------------------------------------------------------------------------------------------- per-cell fields
const FAKE_RESULT = { resultClass: 'approximate', actions: [{ id: 'fold', kind: 'fold', frequency: 0.4, evBB: 0 }, { id: 'call', kind: 'call', frequency: 0.6, evBB: 1 }], errors: [],
  solver: { build: 'aaaaaaaaaaaaaaaa', version: '5.37', programSha256: 'b'.repeat(64), kind: 'dev-override' }, request: { limits: { threads: 1 }, evStages: { enabled: true, timeBudgetMs: 30000, policy: 'auto' }, linked: { budgets: { preflop: 1000 } } },
  coverage: { quality: { qualityClass: 'approximate', checks: [{ id: 'ev-ci95', status: 'PASS', measured: 0.1, threshold: 0.2 }, { id: 'continuation-fallback', status: 'PASS', measured: 0.12, threshold: 0.25 }],
    evPolicy: { used: 'averageThenCurrent', requested: 'auto', source: 'engine' }, evTwoStage: { decision: 'secondRun', judged: 'second', firstSamples: 2000, neededSamples: 9000, cap: 64000000, capBy: null, secondSamples: 9000, pooled: false },
    evRuns: [{ role: 'first', judged: false, seed: 7, policy: 'averageThenCurrent', samplesRequested: 2000, samplesEvaluated: 2000, status: 'completed', ok: true, halfWidthBB: 0.3, thresholdBB: 0.2, evCi95: 'FAIL', wallMs: 1234 },
      { role: 'second', judged: true, seed: 8, policy: 'averageThenCurrent', samplesRequested: 9000, samplesEvaluated: 9000, status: 'completed', ok: true, halfWidthBB: 0.1, thresholdBB: 0.2, evCi95: 'PASS', wallMs: 5000 }],
    fallbackByAction: { available: true, policy: 'averageThenCurrent', evRun: 'second', nodeFallbackShare: 0.072, nodeCurrentShare: 0.03, maxActionFallbackShare: 0.12, maxActionCurrentShare: 0.05,
      actions: [{ id: 'fold', frequency: 0.4, fallbackShare: 0, currentShare: 0, averageShare: 1, averageShareSource: 'engine', contribution: 0 }, { id: 'call', frequency: 0.6, fallbackShare: 0.12, currentShare: 0.05, averageShare: 0.83, averageShareSource: 'engine', contribution: 0.072 }] },
    currentContinuation: { maxActionCurrentShare: 0.05, nodeCurrentShare: 0.03 } } }, gtoClaim: false, accuracyVerified: false };

test('M6.6 B bench row: settings (functions left out) and the per-cell fields of a result; null-safe on an empty result', () => {
  const s = BR.settingsOf({ limits: { threads: 1 }, onEngineOutputs: () => {}, tool: 'x', evTwoStage: { enabled: true, timeBudgetMs: 30000 } }, FAKE_RESULT);
  assert.equal(s.given.onEngineOutputs, undefined); assert.equal(s.given.tool, undefined); assert.deepEqual(s.given.evTwoStage, { enabled: true, timeBudgetMs: 30000 });
  assert.deepEqual(s.request.linked.budgets, { preflop: 1000 }); assert.equal(s.request.evStages.policy, 'auto');
  const b = BR.benchOf(FAKE_RESULT);
  assert.equal(b.engine.build, 'aaaaaaaaaaaaaaaa'); assert.equal(b.evPolicy.used, 'averageThenCurrent'); assert.equal(b.evTwoStage.decision, 'secondRun'); assert.equal(b.evTwoStage.pooled, false);
  assert.deepEqual(b.evRuns.map((r) => [r.role, r.samplesRequested, r.judged, r.wallSeconds]), [['first', 2000, false, 1.23], ['second', 9000, true, 5]]);
  assert.deepEqual(b.evCi95, { status: 'PASS', halfWidthBB: 0.1, thresholdBB: 0.2 }); assert.equal(b.continuationFallback.measured, 0.12);
  assert.equal(b.fallbackByAction.actions[1].currentShare, 0.05); assert.equal(b.fallbackByAction.nodeFallbackShare, 0.072); assert.equal(b.currentContinuation.gating, false);
  assert.equal(b.gtoClaim, false); assert.equal(b.accuracyVerified, false);
  const e = BR.benchOf({}); assert.equal(e.engine.build, null); assert.deepEqual(e.evRuns, []); assert.equal(e.fallbackByAction, null); assert.equal(e.evCi95, null);
});

test('M6.6 B solver-coverage: --set-file / --ev-time-budget-s arguments; runCells on an unseen cell records set, settings and bench; B0 options unchanged', async () => {
  const out = path.join(os.tmpdir(), 'm66-b.jsonl');
  const o = SC.parseArgs(['--out', out, '--set-file', SET, '--ids', 'U66:t8:river:01', '--ev-two-stage', '--ev-time-budget-s', '30']); assert.equal(o.setFile, SET); assert.equal(o.evTimeBudgetMs, 30000);
  assert.throws(() => SC.parseArgs(['--out', out, '--ev-time-budget-s', '30']), /needs --ev-two-stage/);
  assert.throws(() => SC.parseArgs(['--out', out, '--set-file', SET, '--pc', 'x.json']), /--set-file/);
  const C = SC.setCellsOf(SET); assert.equal(C.subset.length, 64);
  const d = tmp();
  try {
    const calls = [], an = { analyze: async (rec, k, opt) => { calls.push(opt); return FAKE_RESULT; } };
    const id = C.subset.find((x) => /preflop/.test(x));
    await SC.runCells(C.byId, [id], { profile: 'm64', analyzer: an, engine: { huSolver: false }, out: path.join(d, 'b1.jsonl'), evTwoStage: true, evTimeBudgetMs: 30000, evPolicy: 'auto', abstractUpstream: true });
    const row = SC.readJsonl(path.join(d, 'b1.jsonl'))[0];
    assert.equal(row.set, 'unseen'); assert.equal(row.id, id); assert.equal(row.bench.engine.build, 'aaaaaaaaaaaaaaaa'); assert.deepEqual(row.settings.given.evTwoStage, { enabled: true, timeBudgetMs: 30000 });
    assert.equal(row.settings.given.abstractUpstreamWhenOverMemory, true); assert.equal(row.recordKey, C.byId.get(id).recordKey);
    assert.deepEqual(calls[0].evTwoStage, { enabled: true, timeBudgetMs: 30000 });
    await SC.runCells(C.byId, [id], { profile: 'm64', analyzer: an, engine: { huSolver: false }, out: path.join(d, 'b0.jsonl') });
    assert.equal(calls[1].evTwoStage, false, 'B0: the 6.5 one-run EV'); assert.equal(calls[1].evPolicy, 'average'); assert.equal(calls[1].abstractUpstreamWhenOverMemory, undefined);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('M6.6 B decisions62: EV options reach the preflop-rooted study only when given; entries carry settings and bench', async () => {
  assert.equal(D.parseArgs(['--out', '/tmp/a', '--ev-two-stage', '--ev-time-budget-s', '40']).evTimeBudgetMs, 40000);
  assert.throws(() => D.parseArgs(['--out', '/tmp/a', '--ev-time-budget-s', '40']), /needs --ev-two-stage/);
  const pre = D.loadCells().cells.filter((x) => x.id === 'C:t8:25bb:facing-3bet'), d = tmp(), calls = [];
  const v1 = { source: { kind: 'native-calculation' }, actions: [{ id: 'fold', kind: 'fold', frequency: 1, evBB: 0 }], errors: [], coverage: { status: 'exact', warnings: [], quality: {} }, solver: { build: 'cccccccccccccccc' }, gtoClaim: false, accuracyVerified: false };
  const a64 = { analyze: async (rec, k, opt) => { calls.push(opt); return v1; } }, la = { analyze: async () => FAKE_RESULT };
  try {
    await D.runEntries(D.entriesOf(pre, [100000]), { out: path.join(d, 'b0.jsonl'), analyzer64: a64, linked: la, engine: {}, threads: 1, memMiB: 2048, evSamples: 2000 });
    assert.ok(!('evTwoStage' in calls[0]) && !('evPolicy' in calls[0]), 'B0: the 6.4 analyzer request keeps its 6.5 options');
    await D.runEntries(D.entriesOf(pre, [100000]), { out: path.join(d, 'b1.jsonl'), analyzer64: a64, linked: la, engine: {}, threads: 1, memMiB: 2048, evSamples: 2000, evTwoStage: true, evTimeBudgetMs: 40000, evPolicy: 'auto' });
    assert.deepEqual(calls[1].evTwoStage, { enabled: true, timeBudgetMs: 40000 }); assert.equal(calls[1].evPolicy, 'auto');
    const row = D.readJsonl(path.join(d, 'b1.jsonl'))[0]; assert.equal(row.bench.engine.build, 'cccccccccccccccc'); assert.equal(row.settings.given.evPolicy, 'auto');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('M6.6 B stability: --set-file, --subset cov134 and --shard', () => {
  const out = path.join(os.tmpdir(), 'm66-stab.json');
  const o = ST.parseArgs(['--out', out, '--set-file', SET, '--shard', '3/16']); assert.deepEqual(o.shard, { i: 3, n: 16 });
  const all = ST.decisionsAll(o), part = ST.decisionsOf(o);
  assert.equal(all.length, 64); assert.deepEqual(part.map((x) => x.id), all.filter((_, i) => i % 16 === 2).map((x) => x.id));
  for (const x of part) { assert.equal(typeof x.record, 'object'); assert.ok(Number.isInteger(x.players)); }
  assert.equal(ST.parseArgs(['--out', out, '--subset', 'cov134']).subset, 'cov134');
  assert.throws(() => ST.parseArgs(['--out', out, '--subset', 'x']), /--subset/); assert.throws(() => ST.parseArgs(['--out', out, '--set-file', SET, '--subset', 'cov134']), /alone/);
  assert.throws(() => ST.decisionsOf(ST.parseArgs(['--out', out, '--set-file', SET, '--ids', 'U66:none'])), /unknown decision/);
});

// ------------------------------------------------------------------------------------------------------------- report
function row(id, street, cls, extra) {
  const base = { profile: 'm65-m2', rowKind: 'route', id, street, ran: true, usable: false, usableWithQuality: false, usableAbstracted: false, error: null, quality: { checks: [{ id: 'continuation-fallback', status: 'PASS', measured: 0.1, threshold: 0.25 }] } };
  if (cls === 'approved') Object.assign(base, { usable: true, usableWithQuality: true, resultClass: 'approximate' });
  if (cls === 'produced') Object.assign(base, { usable: true, resultClass: 'approximate' });
  if (cls === 'abstracted') Object.assign(base, { usableAbstracted: true, resultClass: 'approximate-abstracted' });
  if (cls === 'refused') Object.assign(base, { error: 'hu-memory-refused', resultClass: 'error' });
  if (cls === 'notrun') Object.assign(base, { ran: false, reason: 'NOT RUN: x' });
  return Object.assign(base, extra || {});
}
test('M6.6 B report: classes per street, produced includes approved, abstracted apart, targets with the measured value and never a pass', () => {
  const rows = [row('a', 'preflop', 'approved'), row('b', 'preflop', 'produced'), row('c', 'flop', 'abstracted'), row('d', 'turn', 'refused'), row('e', 'river', 'notrun'), row('f', 'river', 'approved', { quality: { checks: [{ id: 'continuation-fallback', status: 'PASS', measured: 0.3, threshold: 0.25 }] } })];
  const t = REP.tally(rows);
  assert.deepEqual([t.total.decisions, t.total.produced, t.total.qualityApproved, t.total.approximateAbstracted, t.total.refused, t.total.notRun], [6, 3, 2, 1, 1, 1]);
  assert.equal(t.byStreet.turn.refusalCodes['hu-memory-refused'], 1);
  const S = REP.setSummary({ rows: rows.concat([Object.assign(row('a', 'preflop', 'approved'), { rowKind: 'hu-mw-fallback' })]), bad: 0, sources: [{ file: 'x', lines: 7 }] }, { version: '5.36', build: '7f8469d8a33cab7f' });
  assert.equal(S.comparisonRows, 1); assert.equal(S.tally.total.decisions, 6);
  assert.equal(S.targets.availability.target, 95); assert.equal(S.targets.availability.measured, 50); assert.equal(S.targets.quality.measured, 33.3);
  assert.equal(S.targets.qualityByStreet.preflop.target, 80); assert.equal(S.targets.qualityByStreet.river.target, 90);
  assert.equal(S.targets.medianContinuationFallback.measured, 10, 'median of 0.1 x4 and 0.3 (the not-run row left out)');
  assert.equal(S.cells[0].engineBuild, '7f8469d8a33cab7f'); assert.equal(S.cells[0].engineBuildSource, 'request'); assert.equal(S.cells[0].fallbackByAction, 'not recorded (6.5 row)');
  const md = REP.renderMarkdown(REP.buildReport({ cov134B0: { rows, bad: 0, sources: [] }, cov134B1: { rows, bad: 0, sources: [] } }, { engineB0: REP.parseEngine('5.36:7f8469d8a33cab7f') }));
  const targetLines = md.split('\n').filter((l) => /^\| (availability|quality-approved|median continuation)/.test(l));
  assert.ok(targetLines.length >= 12);
  for (const l of targetLines) assert.ok(!/PASS|FAIL|pass|fail|met|achieved/.test(l), 'a target line is never a verdict: ' + l);
  assert.match(md, /never reported as a pass/); assert.match(md, /approximate-abstracted \(separate\)/);
  assert.equal(REP.median([3, 1, 2]), 2); assert.equal(REP.median([4, 1, 3, 2]), 2.5); assert.equal(REP.median([]), null);
});

test('M6.6 B report: 62-decision own route per budget; a missing own-route entry is counted as not run; files merged last line wins', () => {
  const e = (id, study, budget, street, live, cls) => Object.assign(row(id, street, cls), { study, budget, live, decisionStreet: street, profile: undefined, rowKind: undefined });
  const rows = [e('p', 'preflop-rooted', 1, 'preflop', 2, 'approved'), e('h', 'preflop-rooted', 1, 'flop', 2, 'produced'), e('h', 'hu-dcfr', 1, 'flop', 2, 'refused'), e('m', 'postflop-rooted', 1, 'turn', 3, 'produced'),
    e('p', 'preflop-rooted', 2, 'preflop', 2, 'approved'), e('h', 'hu-dcfr', 2, 'flop', 2, 'approved')];
  const s = REP.d62Summary({ rows, bad: 0, sources: [] });
  assert.equal(s.decisions, 3); assert.deepEqual(s.budgets, [1, 2]);
  assert.deepEqual(s.missingOwnRouteEntries, { 2: 1 }, 'm has no entry at budget 2');
  const b1 = s.perBudget[1].tally.total, b2 = s.perBudget[2].tally.total;
  assert.deepEqual([b1.decisions, b1.produced, b1.refused], [3, 2, 1], 'h counted on hu-dcfr (refused), not on preflop-rooted');
  assert.deepEqual([b2.decisions, b2.qualityApproved, b2.notRun], [3, 2, 1]);
  assert.equal(REP.d62Primary({ street: 'flop', live: 7 }), 'preflop-rooted');
  const d = tmp();
  try {
    fs.writeFileSync(path.join(d, 'a.jsonl'), JSON.stringify(row('x', 'flop', 'refused')) + '\n' + JSON.stringify(row('y', 'flop', 'produced')) + '\nnot json\n');
    fs.writeFileSync(path.join(d, 'b.jsonl'), JSON.stringify(row('x', 'flop', 'approved')) + '\n');
    const r = REP.readRows([path.join(d, 'a.jsonl'), path.join(d, 'b.jsonl')]);
    assert.equal(r.rows.length, 2); assert.equal(r.bad, 1); assert.equal(r.rows.find((x) => x.id === 'x').usableWithQuality, true, 'the last line wins');
    const io = { out: () => {}, err: () => {} };
    assert.equal(REP.main(['--cov134-b1', path.join(d, 'a.jsonl'), '--out', path.join(d, 'r.json'), '--md', path.join(d, 'r.md'), '--merged-dir', path.join(d, 'm'), '--engine-b1', '5.37:94e4ca4f56a7eba9'], io), 0);
    assert.ok(fs.existsSync(path.join(d, 'm', 'cov134-b1.jsonl'))); assert.equal(JSON.parse(fs.readFileSync(path.join(d, 'r.json'), 'utf8')).gtoClaim, false);
    assert.equal(REP.main(['--engine-b1', 'nope', '--out', path.join(d, 'r.json')], io), 2);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

// ------------------------------------------------------------------------------------------------------------- CI glue
const DRAFTS = ['m66-bench-request.json', 'm66-bench-request-b0-unseen.json', 'm66-q537-request.json'].map((f) => path.join(ROOT, 'ci-drafts', f));
test('M6.6 B CI glue: the draft requests are valid; bad values are refused; matrix; shard split equal to the tools', () => {
  for (const f of DRAFTS) { const r = JSON.parse(fs.readFileSync(f, 'utf8')); assert.deepEqual(CI.validateRequest(r), [], path.basename(f)); for (const s of r.sets) assert.ok(s.timeoutMinutes <= 285, s.id); }
  const r = JSON.parse(fs.readFileSync(DRAFTS[0], 'utf8'));
  assert.equal(CI.matrix(r).include.length, r.sets.reduce((a, s) => a + s.shards, 0));
  assert.equal(r.engine.select, 'build-537'); assert.ok(r.sets.find((s) => s.id === 'unseen-b1').args.includes(U.DEFAULT_SET));
  const bad = (f) => { const x = JSON.parse(JSON.stringify(r)); f(x); return CI.validateRequest(x).join('; '); };
  assert.match(bad((x) => { x.sets[0].timeoutMinutes = 300; }), /timeoutMinutes/);
  assert.match(bad((x) => { x.sets[0].args.push('a;rm'); }), /plain strings/);
  assert.match(bad((x) => { x.sets[0].args.push('--shard', '1/2'); }), /added by the glue/);
  assert.match(bad((x) => { x.sets[0].args = x.sets[0].args.filter((a) => a !== '{OUT}'); }), /\{OUT\}/);
  assert.match(bad((x) => { x.sets[0].tool = 'tools/other.cjs'; }), /tool must be/);
  assert.match(bad((x) => { x.sets[0].output = 'json'; }), /writes jsonl/);
  assert.match(bad((x) => { x.engine = { select: 'build-537', ref: 'eightmax-5.37', commit: 'abc' }; }), /40 hex/);
  assert.match(bad((x) => { x.engine = { select: 'release-536', file: '/etc/passwd', sha256: 'a'.repeat(64), build: 'b'.repeat(16), version: '5.36' }; }), /release-536/);
  assert.match(bad((x) => { x.report.files['cov134-b0'] = '../x.jsonl'; }), /m66-bench/);
  assert.match(bad((x) => { x.report.sets['cov134-b1'] = 'nope'; }), /no set/);
  assert.match(bad((x) => { x.realTests = ['tests/x.js']; }), /realTests/);
  assert.match(bad((x) => { x.tree.file = 'tree.tar.gz'; }), /tree/);
  for (const [len, n] of [[134, 20], [64, 8], [7, 3]]) for (let i = 1; i <= n; i++) {
    const ids = Array.from({ length: len }, (_, k) => k);
    assert.deepEqual(CI.shardSplit(len, i, n), ids.filter((_, k) => k % n === i - 1), 'the solver-coverage / stability rule');
    assert.deepEqual(CI.shardSplit(len, i, n), D.shardOf(ids.map((k) => ({ k })), { i, n }).map((x) => x.k), 'the decisions62 rule');
  }
});

test('M6.6 B CI glue: merge (last line wins), the shard estimate, the TAP judgement (a skipped required test is not a pass)', () => {
  const m = CI.mergeSet(['{"id":"a","study":"s","budget":1,"v":1}\n{"id":"b","study":"s","budget":1}\nbad\n', '{"id":"a","study":"s","budget":1,"v":2}\n'], CI.TOOLS['tools/decisions62-0370m65.cjs'].key);
  assert.equal(m.lines.length, 2); assert.equal(m.bad, 1); assert.equal(JSON.parse(m.lines[1]).v, 2);
  const e = CI.estimate([{ timing: { totalMs: 1000 } }, { wallMs: 3000 }, {}, { timing: { totalMs: 5000 } }], 2, 2);
  assert.deepEqual(e.shards.map((s) => s.estimatedSeconds), [2, 16], 'shard 1: rows 0,2 (1 s + no time) x2; shard 2: rows 1,3 (3 s + 5 s) x2'); assert.equal(e.rowsWithoutTime, 1); assert.match(e.label, /ESTIMATE/); assert.equal(e.underJobLimit, true);
  const tap = ['TAP version 13', 'ok 1 - M6.6 Q EV REAL 5.37: x # SKIP EIGHTMAX_M66_MWCLI_537 not set', 'ok 2 - other', 'not ok 3 - broken', '1..3'].join('\n');
  const s1 = CI.tapSummary(tap, ['M6.6 Q EV REAL 5.37', 'not there']);
  assert.deepEqual(s1.counts, { PASS: 1, FAIL: 1, SKIPPED: 1, TODO: 0 }); assert.equal(s1.ok, false);
  assert.deepEqual(s1.required.map((x) => x.status), ['SKIPPED', 'NOT RUN']);
  const s2 = CI.tapSummary(['ok 1 - M6.6 Q EV REAL 5.37: x', 'ok 2 - y'].join('\n'), ['M6.6 Q EV REAL 5.37']); assert.equal(s2.ok, true);
});

test('M6.6 B workflow drafts: shard jobs <= 300 minutes, request trigger, results branches, write only in merge, the 5.37 build from the request commit', () => {
  const b = fs.readFileSync(path.join(ROOT, 'ci-drafts/m66-bench.yml'), 'utf8'), q = fs.readFileSync(path.join(ROOT, 'ci-drafts/m66-q537.yml'), 'utf8');
  for (const [name, y] of [['bench', b], ['q537', q]]) {
    for (const m of y.matchAll(/timeout-minutes: (\d+)/g)) assert.ok(+m[1] <= 300, name + ' timeout ' + m[1]);
    assert.equal((y.match(/contents: write/g) || []).length, 1, name + ': only the merge job writes');
    assert.ok(!/secrets\./.test(y), name + ': no secrets');
    assert.match(y, /persist-credentials: false/);
    assert.match(y, /ref: \$\{\{ needs\.plan\.outputs\.engineCommit \}\}/); assert.match(y, /git -C em rev-parse HEAD/);
    assert.match(y, /sh source\/native\/build\.sh linux/); assert.match(y, /engine-info/); assert.match(y, /sha256sum -c -/);
    assert.match(y, /mapfile -t A < "\$BENCH_ARGS"/); assert.match(y, /timeout --kill-after=30s "\$\{BENCH_TIMEOUT_MIN\}m" node "\$BENCH_TOOL" "\$\{A\[@\]\}"/); assert.match(y, / finish .*--exit-code "\$C"/);
    assert.ok(!/\beval\b/.test(y), name + ': no eval');
  }
  // review finding B-6: the design 6.3 branch name m66-0370-results/<run>-<job> (job = the request round), and an incomplete run fails
  for (const y of [b, q]) { assert.match(y, /BR="m66-0370-results\/\$\{GITHUB_RUN_ID\}-\$\{ROUND\}"/); assert.match(y, /ROUND: \$\{\{ needs\.plan\.outputs\.round \}\}/); assert.match(y, /s\.complete !== true/); assert.ok(!/m66-(bench|q537)-results/.test(y)); } assert.match(b, /paths: \['m66-bench-request\.json'\]/); assert.match(b, /runs-on: ubuntu-latest\n    timeout-minutes: 300/);
  assert.match(b, /engineSelect == 'release-536'/); assert.match(b, /engineSelect == 'build-537'/);
  assert.match(q, /EIGHTMAX_M66_MWCLI_537="\$E"/); assert.match(q, /tap-summary --tap/); assert.match(q, /build-537/);
});

test('M6.6 B CI glue: engine-info through the bridge (fake 5.37 engine), prepare / finish (args file, environment, meta), merge + report in process', async () => {
  const FAKE = path.join(ROOT, 'tests/fixtures/m66/fake-engines/fake-ev-537.cjs'), d = tmp();
  try {
    const repo = path.join(d, 'repo'); fs.mkdirSync(path.join(repo, 'm66-bench'), { recursive: true });
    const req = JSON.parse(fs.readFileSync(DRAFTS[2], 'utf8')); req.engine.expectBuild = '537fe0e000000004'; req.sets = [req.sets[0]];
    req.sets[0] = Object.assign({}, req.sets[0], { id: 'cov', tool: 'tools/solver-coverage-0370m65.cjs', output: 'jsonl', split: 'shard', shards: 2, args: ['--out', '{OUT}', '--profile', 'm64'] });
    delete req.sets[0].engineVersion; req.report = { sets: { 'cov134-b1': 'cov' }, files: { 'cov134-b0': 'm66-bench/b0/cov.jsonl' } }; delete req.realTests; delete req.requireTests;
    assert.deepEqual(CI.validateRequest(req), []);
    const rq = path.join(repo, 'req.json'); fs.writeFileSync(rq, JSON.stringify(req));
    const MB = require('../analysis/mwcli-bridge.cjs'), br = MB.create({ program: FAKE, runner: process.execPath, programArgsPrefix: [FAKE] });
    const info = await CI.engineInfo(req, FAKE, br);
    assert.deepEqual([info.build, info.version, info.problems], ['537fe0e000000004', '5.37', []]); assert.ok(info.evPolicies.includes('averageThenCurrent'));
    const bad = await CI.engineInfo(Object.assign({}, req, { engine: Object.assign({}, req.engine, { expectBuild: 'ffffffffffffffff' }) }), FAKE, br); assert.match(bad.problems.join(), /not the expected/);
    const ej = path.join(d, 'engine.json'); fs.writeFileSync(ej, JSON.stringify(info));
    const CELL = 'B:t8:25bb:flop:multiway:first';   // a planned cell of the 134 (review B-2: rows are counted against the plan)
    const res = path.join(d, 'results'), o = { request: rq, set: 'cov', shard: '2/2', engine: ej, mwcli: FAKE, results: res };
    const genv = path.join(d, 'genv'); fs.writeFileSync(genv, ''); const old = process.env.GITHUB_ENV; process.env.GITHUB_ENV = genv;
    let p; try { p = CI.prepare(o); } finally { if (old === undefined) delete process.env.GITHUB_ENV; else process.env.GITHUB_ENV = old; }
    const out = path.join(res, 'cov', 'cov-2.jsonl');
    assert.deepEqual(fs.readFileSync(path.join(res, 'cov', 'cov-2.args'), 'utf8').split('\n'), ['--out', out, '--profile', 'm64', '--shard', '2/2', '']);
    const ge = fs.readFileSync(genv, 'utf8'); assert.match(ge, /^EIGHTMAX_M66_MWCLI_537=/m); assert.match(ge, /^BENCH_TIMEOUT_MIN=\d+$/m); assert.match(ge, /^BENCH_TOOL=tools\/solver-coverage-0370m65\.cjs$/m);
    assert.equal(p.meta.exitCode, null);
    assert.throws(() => CI.prepare(Object.assign({}, o, { shard: '3/2' })), /--shard/);
    assert.throws(() => CI.prepare(Object.assign({}, o, { mwcli: rq })), /not the recorded engine/);
    fs.writeFileSync(out, JSON.stringify(Object.assign(row(CELL, 'flop', 'produced'), { profile: 'm64' })) + '\n');
    assert.equal(CI.finish(Object.assign({}, o, { 'exit-code': '124', 'wall-seconds': '17100' })).timedOut, true);
    // shard 1 prepared but never finished (the job was stopped): listed as unfinished
    CI.prepare(Object.assign({}, o, { shard: '1/2' }));
    fs.mkdirSync(path.join(repo, 'm66-bench', 'b0'), { recursive: true }); fs.writeFileSync(path.join(repo, 'm66-bench', 'b0', 'cov.jsonl'), JSON.stringify(Object.assign(row(CELL, 'flop', 'refused'), { profile: 'm64' })) + '\n');
    const logs = []; const ol = console.log; console.log = (t) => logs.push(t);
    try { assert.equal(await CI.merge({ request: rq, in: res, out: path.join(d, 'out'), repo, engine: ej }), 0); } finally { console.log = ol; }
    const S = JSON.parse(fs.readFileSync(path.join(d, 'out', 'SUMMARY.json'), 'utf8')), st = S.sets[0];
    assert.deepEqual([st.shardsFound, st.shardsMissing, st.shardsTimedOut, st.shardsUnfinished, st.lines], [2, [], [2], [1], 1]);
    assert.equal(S.report.exitCode, 0); assert.ok(!JSON.stringify(S.report).includes(d), 'no local path in the report arguments');
    const R = JSON.parse(fs.readFileSync(path.join(d, 'out', 'BENCH-REPORT.json'), 'utf8'));
    assert.equal(R.cov134.b1.tally.total.produced, 1); assert.equal(R.cov134.b0.tally.total.refused, 1); assert.equal(R.cov134.b1.engine.build, '537fe0e000000004');
    // review finding B-2: the planned 134 cells are the denominator (EXPECTED.json); the run is incomplete (a timed-out and an unfinished shard)
    assert.equal(S.complete, false); assert.equal(R.complete, false); assert.deepEqual(R.shards.incompleteSets, ['cov']);
    assert.equal(R.cov134.b1.tally.total.decisions, 134); assert.equal(R.cov134.b1.tally.total.notRun, 133); assert.equal(R.cov134.b1.absent.length, 133); assert.deepEqual(R.cov134.b1.unplanned, []);
    assert.equal(R.cov134.b0.tally.total.decisions, 134, 'the B0 file gets the plan of the B1 set');
    assert.match(fs.readFileSync(path.join(d, 'out', 'BENCH-REPORT.md'), 'utf8'), /INCOMPLETE RUN/);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

// ------------------------------------------------------------------------------------------------------------- review fix pass
test('M6.6 B review B-2: a truncated input (lost shard) lowers the percentages: the planned set is the denominator (cells, unseen, 62 decisions, stability)', () => {
  const ids = Array.from({ length: 134 }, (_, k) => 'c' + k), street = Object.fromEntries(ids.map((id, k) => [id, REP.STREETS[k % 4]]));
  const all = ids.map((id, k) => row(id, street[id], k % 3 ? 'approved' : 'produced')), first60 = all.slice(0, 60);
  const exp = { ids, street };
  const without = REP.setSummary({ rows: first60, bad: 0, sources: [] }, null), withP = REP.setSummary({ rows: first60, bad: 0, sources: [] }, null, exp);
  assert.equal(without.tally.total.decisions, 60); assert.equal(without.denominator, REP.NO_EXPECTED);
  assert.equal(withP.tally.total.decisions, 134); assert.equal(withP.tally.total.notRun, 74); assert.equal(withP.absent.length, 74);
  assert.equal(withP.tally.total.notRunReasons[REP.ABSENT], 74);
  assert.equal(withP.targets.availability.measured, 44.8, 'availability 60 / 134 (every present row produced)'); assert.equal(without.targets.availability.measured, 100);
  assert.ok(withP.targets.availability.measured < without.targets.availability.measured, 'a lost shard never raises the availability');
  for (const s of REP.STREETS) assert.equal(withP.tally.byStreet[s].decisions, ids.filter((id) => street[id] === s).length, s);
  // a planned input without any file: every planned decision is absent
  assert.equal(REP.setSummary(null, null, exp).tally.total.notRun, 134);
  // 62 decisions: a decision whose every entry was lost still counts at every planned budget
  const e = (id, study, budget, st, live) => Object.assign(row(id, st, 'approved'), { study, budget, live, decisionStreet: st, profile: undefined, rowKind: undefined });
  const d = REP.d62Summary({ rows: [e('p', 'preflop-rooted', 1, 'preflop', 2)], bad: 0, sources: [] }, null, { ids: ['p', 'q'], street: { p: 'preflop', q: 'river' }, live: { p: 2, q: 3 }, budgets: [1, 2] });
  assert.deepEqual(d.budgets, [1, 2]); assert.equal(d.decisions, 2); assert.deepEqual(d.missingOwnRouteEntries, { 1: 1, 2: 2 });
  assert.deepEqual([d.perBudget[1].tally.total.decisions, d.perBudget[1].tally.total.qualityApproved, d.perBudget[2].tally.total.notRun], [2, 1, 2]);
  assert.equal(d.perBudget[1].tally.byStreet.river.notRun, 1);
  // stability: a planned decision without a result is NOT RUN (absent), on its planned street
  const t = tmp();
  try {
    const f = path.join(t, 's.json'); fs.writeFileSync(f, JSON.stringify({ partial: true, planned: ['U66:t8:river:01', 'U66:t8:preflop:03'], decisions: [{ id: 'U66:t8:river:01', players: 3, routes: ['x'], valueStability: { status: 'FAIL', measured: 1 } }] }));
    const st = REP.stabilitySummary([f], new Map(), { ids: ['U66:t8:river:01', 'U66:t8:preflop:03', 'B:t8:25bb:turn:3bet:first'], street: {} });
    assert.equal(st.total.decisions, 3); assert.equal(st.total.absent, 2); assert.equal(st.total['NOT RUN'], 2); assert.equal(st.total.FAIL, 1);
    assert.deepEqual(Object.keys(st.byStreet).sort(), ['preflop', 'river', 'turn']); assert.deepEqual(st.partialFiles, ['s.json']);
  } finally { fs.rmSync(t, { recursive: true, force: true }); }
});

test('M6.6 B review B-4: the street of an id is matched between colons (preflop is never flop)', () => {
  assert.equal(REP.streetOfId('U66:t8:preflop:03'), 'preflop'); assert.equal(REP.streetOfId('U66:c6:flop:01'), 'flop');
  assert.equal(REP.streetOfId('B:t8:25bb:turn:3bet:first'), 'turn'); assert.equal(REP.streetOfId('C:t8:25bb:flop-facing-jam'), 'unknown');
  assert.equal(REP.streetOfId('A:t8:25bb:BTN:first-in'), 'unknown');
  const t = tmp();
  try {
    const f = path.join(t, 's.json'); fs.writeFileSync(f, JSON.stringify({ decisions: [{ id: 'U66:t8:preflop:03', players: 8, routes: [], valueStability: { status: 'NOT RUN' } }] }));
    assert.deepEqual(Object.keys(REP.stabilitySummary([f], new Map()).byStreet), ['preflop']);
  } finally { fs.rmSync(t, { recursive: true, force: true }); }
});

test('M6.6 B review B-3 / B-2 / B-7: the matrix section (static), shard status, planned decisions from the request, out-of-scope decisions per street', () => {
  const t = tmp();
  try {
    const mk = (f, status, build) => { fs.writeFileSync(f, JSON.stringify({ capabilitiesFrom: 'x', summary: { cells: 3, fingerprint: 'fp', engine: { version: '5.3x', build, huSolver: true } }, skipped: [], notProduced: [], notRun: [], cells: [{ id: 'a', street: 'preflop', status: 'exact', defaultPathClass: 'trained' }, { id: 'b', street: 'flop', status, defaultPathClass: status === 'exact' ? 'trained' : 'unsupported' }, { id: 'c', street: 'river', status: 'exact', defaultPathClass: 'trained' }] })); return f; };
    const m0 = REP.matrixSummary(mk(path.join(t, 'm0.json'), 'unsupported', '7f8469d8a33cab7f')), m1 = REP.matrixSummary(mk(path.join(t, 'm1.json'), 'exact', '94e4ca4f56a7eba9'));
    assert.equal(m0.total.cells, 3); assert.equal(m0.byStreet.flop.status.unsupported, 1); assert.equal(m0.static, true);
    const c = REP.matrixCompare(m0, m1); assert.deepEqual(c.moves, { 'unsupported/unsupported -> exact/trained': 1 }); assert.equal(c.unchanged, 2);
    fs.writeFileSync(path.join(t, 'S.json'), JSON.stringify({ sets: [{ id: 'a', shards: 2, shardsFound: 1, shardsMissing: [2], shardsTimedOut: [], shardsFailed: [], shardsUnfinished: [] }, { id: 'b', shards: 1, shardsFound: 1, shardsMissing: [], shardsTimedOut: [], shardsFailed: [], shardsUnfinished: [] }] }));
    const ss = REP.shardStatus(path.join(t, 'S.json')); assert.equal(ss.complete, false); assert.deepEqual(ss.incompleteSets, ['a']);
    const io = { out: () => {}, err: () => {} };
    assert.equal(REP.main(['--matrix-b0', path.join(t, 'm0.json'), '--matrix-b1', path.join(t, 'm1.json'), '--shard-status', path.join(t, 'S.json'), '--out', path.join(t, 'r.json'), '--md', path.join(t, 'r.md')], io), 0);
    const md = fs.readFileSync(path.join(t, 'r.md'), 'utf8'); assert.match(md, /2,776-situation matrix \(STATIC support, no training\)/); assert.match(md, /INCOMPLETE RUN/); assert.match(md, /NOT trained/);
    fs.writeFileSync(path.join(t, 'bad.json'), '{"format":"x"}'); assert.equal(REP.main(['--expected', path.join(t, 'bad.json'), '--out', path.join(t, 'r.json')], io), 2);
  } finally { fs.rmSync(t, { recursive: true, force: true }); }
  // the planned decisions of the B1 request, as the tools select them
  const r = JSON.parse(fs.readFileSync(DRAFTS[0], 'utf8')), E = CI.expectedOf(r).inputs;
  assert.equal(E['cov134-b1'].ids.length, 134); assert.equal(E['cov134-b0'].ids.length, 134); assert.equal(E['unseen-b1'].ids.length, 64);
  assert.equal(E['d62-b1'].ids.length, 62); assert.deepEqual(E['d62-b1'].budgets, [100000, 250000, 500000, 1000000, 2000000, 4000000]); assert.deepEqual(E['d62-b0'].ids, E['d62-b1'].ids);
  assert.equal(E.stability.ids.length, 134 + 64); assert.ok(!E['matrix-b1'], 'the static matrix has no per-decision plan');
  const out = Object.values(E['unseen-b1'].route).filter((x) => x === 'unsupported-players').length;
  assert.equal(out, 13, '13 unseen postflop decisions have more than 6 live players at the street root');
  const rows = E['unseen-b1'].ids.map((id) => row(id, E['unseen-b1'].street[id], 'produced'));
  const S = REP.setSummary({ rows, bad: 0, sources: [] }, null, E['unseen-b1']);
  assert.equal(S.scope.total.outOfScope, 13); assert.deepEqual(['flop', 'turn', 'river'].map((k) => S.scope.byStreet[k].outOfScope), [7, 2, 4]);
  assert.match(REP.renderMarkdown(REP.buildReport({ unseenB1: { rows, bad: 0, sources: [] } }, { expected: { inputs: { 'unseen-b1': E['unseen-b1'] } } })), /outside every route BY DESIGN/);
  // the matrix sets: B0 on the recorded 7f8469d8 capabilities, B1 on the run's engine
  assert.deepEqual(r.sets.find((s) => s.id === 'matrix-b0').args.slice(0, 2), ['--capabilities', 'tests/fixtures/m66/bench/capabilities-5.36-7f8469d8a33cab7f.json']);
  assert.ok(r.sets.find((s) => s.id === 'matrix-b1').args.includes('--engine')); assert.equal(r.report.sets['matrix-b1'], 'matrix-b1');
  assert.equal(JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m66/bench/capabilities-5.36-7f8469d8a33cab7f.json'), 'utf8')).build, '7f8469d8a33cab7f');
  assert.match(r._fillIn.join(' '), /49688348770-attempt-2/, 'review B-1: the complete B0 results');
});

test('M6.6 B review B-5: the stability tool reports after every decision (onDecision) so a stopped shard keeps what it finished', async () => {
  const ST = require('../tools/stability-0370m66.cjs'), seen = [];
  const res = await ST.runStability({ analyze: async () => ({ code: 'x' }), decisions: [{ id: 'a', record: {}, actionIndex: 0 }, { id: 'b', record: {}, actionIndex: 0 }], seeds: [1, 2, 3], onDecision: (r) => seen.push(r.decisions.map((d) => d.id).join(',')) });
  assert.deepEqual(seen, ['a', 'a,b']); assert.equal(res.decisions.length, 2);
  assert.match(fs.readFileSync(path.join(ROOT, 'tools/stability-0370m66.cjs'), 'utf8'), /partial: true, planned:/);
});

test('M6.6 B isolation: the benchmark glue and tools start no process (the workflow starts the tool; the engine is read through the bridge)', () => {
  for (const f of ['tools/bench-ci-0370m66.cjs', 'tools/bench-report-0370m66.cjs', 'tools/bench-row-0370m66.cjs', 'tools/bench-unseen-0370m66.cjs']) {
    const c = fs.readFileSync(path.join(ROOT, f), 'utf8'); assert.ok(!/child_process|\b(spawn|spawnSync|execFile|execFileSync|fork)\s*\(/.test(c), f);
  }
  assert.match(fs.readFileSync(path.join(ROOT, 'tools/bench-ci-0370m66.cjs'), 'utf8'), /require\('\.\.\/analysis\/mwcli-bridge\.cjs'\)/);
});
