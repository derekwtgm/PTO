'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.5 (package C): the 62-decision study tools/decisions62-0370m65.cjs.
//  - the 62 cells (tests/fixtures/m65/coverage/cells62.json, from the 6.4 PC run): composition 57 no-strategy-row + 5 strategy-not-trained;
//  - entries, studies per cell, shards (disjoint, complete), the smoke subset, argument checks (memory at most 2048 MiB);
//  - runEntries with FAKE analyzers fed recorded engine outputs (tests/fixtures/m65/reference/engine-outputs): the per-entry record,
//    hu-dcfr NOT RUN, resume; the specific reason of an unusable entry; budget stability (B -> 2B); the cost estimate; the report;
//  - fix pass: the effective --mem / --threads in every entry and the report (C-R8), usable with quality checks (C-R2), the EV unit of an
//    ICM output (C-R1), --run-hu with an engine that lists huSolver (fake analyzers, and end to end with fake-hu.sh) and the budget meaning
//    of a hu-dcfr entry (C-R9), several limit-check spots in one report (C-R3);
//  - REAL engine (skipped without EIGHTMAX_M65_MWCLI + EIGHTMAX_M65_MWCLI_SHA256): one preflop-rooted entry at 100,000 deals.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const D = require('../tools/decisions62-0370m65.cjs'), Q = require('../analysis/quality.cjs');
const OUT = path.join(ROOT, 'tests/fixtures/m65/reference/engine-outputs');
const read = (f) => JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8'));
const NO36 = process.env.EIGHTMAX_M65_MWCLI && process.env.EIGHTMAX_M65_MWCLI_SHA256 ? false : 'EIGHTMAX_M65_MWCLI + EIGHTMAX_M65_MWCLI_SHA256 (a 5.36 mwcli) not set';
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'm65-d62-'));

test('M6.5 C 62: the cell list - 62 cells, 57 no-strategy-row + 5 strategy-not-trained, street x live composition', () => {
  const cd = D.loadCells(), c = cd.cells;
  assert.equal(c.length, 62); assert.match(cd.source, /^PC coverage run Milestone0\.37\.0-M6\.4/);
  assert.equal(new Set(c.map((x) => x.id)).size, 62);
  const last = (x) => x.pcCodes[x.pcCodes.length - 1];
  assert.equal(c.filter((x) => last(x) === 'no-strategy-row').length, 57); assert.equal(c.filter((x) => last(x) === 'strategy-not-trained').length, 5);
  const by = {}; for (const x of c) { const k = x.street + ' ' + x.live; by[k] = (by[k] || 0) + 1; }
  assert.deepEqual(by, { 'preflop 2': 5, 'flop 2': 12, 'flop 3': 4, 'turn 2': 16, 'turn 3': 4, 'river 2': 16, 'river 3': 5 });
  for (const x of c) assert.ok(x.pcAttempts.length === 2 && x.pcAttempts[0][0] === 20000 && x.pcAttempts[1][0] === 100000, x.id);
});

test('M6.5 C 62: studies, entries, shards (disjoint and complete), the smoke subset', () => {
  const cd = D.loadCells();
  assert.deepEqual(D.BUDGETS, [100000, 250000, 500000, 1000000, 2000000]); assert.equal(D.BUDGET_4M, 4000000);
  assert.deepEqual(D.studiesFor({ street: 'preflop', live: 2 }), ['preflop-rooted']);
  assert.deepEqual(D.studiesFor({ street: 'turn', live: 2 }), ['preflop-rooted', 'hu-dcfr', 'hu-mccfr']);
  assert.deepEqual(D.studiesFor({ street: 'river', live: 3 }), ['preflop-rooted', 'postflop-rooted']);
  const all = D.entriesOf(cd.cells, D.BUDGETS);
  assert.equal(all.length, (5 + 44 * 3 + 13 * 2) * 5); assert.equal(all.length, 815);
  assert.equal(new Set(all.map(D.entryKey)).size, all.length);
  const parts = [1, 2, 3, 4].map((i) => D.shardOf(all, { i, n: 4 }));
  assert.equal(parts.reduce((a, p) => a + p.length, 0), all.length);
  assert.equal(new Set(parts.flat().map(D.entryKey)).size, all.length);
  assert.deepEqual(D.shardOf(all, null), all);
  assert.deepEqual(D.SMOKE.budgets, [100000, 250000]); assert.equal(D.SMOKE.ids.length, 6);
  const smoke = D.entriesOf(cd.cells.filter((x) => D.SMOKE.ids.includes(x.id)), D.SMOKE.budgets);
  assert.equal(smoke.length, 26); assert.equal(smoke.filter((e) => e.study === 'hu-dcfr').length, 4);
  assert.deepEqual(new Set(cd.cells.filter((x) => D.SMOKE.ids.includes(x.id)).map((x) => x.street)), new Set(['preflop', 'flop', 'turn', 'river']));
});

test('M6.5 C 62: arguments - memory at most 2048 MiB, budgets checked, shard i/n, smoke defaults, limit check needs both programs', () => {
  const bad = [['--out', '/tmp/a', '--mem', '4096'], ['--out', '/tmp/a', '--budgets', '5'], ['--out', '/tmp/a', '--shard', '3/2'], ['--out', '/tmp/a', '--studies', 'x'], ['--limit-check', '/tmp/l.json', '--mwcli535', 'rel'], [], ['--out', path.join(ROOT, 'a.jsonl')]];
  for (const a of bad) assert.throws(() => D.parseArgs(a), (e) => e.usage === true, a.join(' '));
  const s = D.parseArgs(['--out', '/tmp/a', '--smoke']); assert.deepEqual(s.ids, D.SMOKE.ids); assert.deepEqual(s.budgets, D.SMOKE.budgets); assert.equal(s.threads, 1); assert.equal(s.memMiB, 2048);
  assert.deepEqual(D.parseArgs(['--out', '/tmp/a', '--smoke', '--budgets', '500000']).budgets, [500000]);
  assert.deepEqual(D.parseArgs(['--out', '/tmp/a', '--shard', '2/5']).shard, { i: 2, n: 5 });
  assert.match(D.parseArgs(['--out', '/tmp/a', '--threads', '2']).threadsLabel, /labelled check/);
});

/** Fake analyzers: the preflop-rooted one (v1 shape) and the linked one (v2), both tapping recorded engine outputs. */
function fakes(o) {
  const node = read('akq-node-1.json'), ev = read('mw3-ev-root-sampled.json'), calls = [];
  const tapAll = (opt, train) => { const t = opt.onEngineOutputs; t('translation', { heroRangeIndex: 0, spec: { rules: { pot0: 20, posted: [0, 0] } } }); t('train', train); if (train.ok) { t('node', o.node || node); t('ev', ev); } };
  const train = (deals) => (o.limitAt && deals > o.limitAt ? { ok: false, code: 'solver-training-incomplete', info: { limitReached: true, trainingDeals: o.limitAt, rows: 999, processPeakRssMiB: 1900 } }
    : { ok: true, totalDeals: deals, wallSeconds: deals / 1e5, peakRssMiB: 100 + deals / 1e4, info: { rows: deals * 10, tableMiB: 1, trainingDeals: deals } });
  const a64 = { analyze: async (rec, k, opt) => { calls.push(['64', opt]); const t = train(opt.limits.deals); tapAll(opt, t);
    if (!t.ok) return { source: { kind: 'none' }, actions: [], errors: [{ code: t.code, message: 'mwcli reached its table limit' }], coverage: { status: 'error', warnings: [], quality: {} }, gtoClaim: false, accuracyVerified: false };
    return { source: { kind: 'native-calculation' }, actions: [{ id: 'fold', kind: 'fold', frequency: 0.25 + opt.limits.deals / 1e8, evBB: 0 }, { id: 'call', kind: 'call', frequency: 0.75 - opt.limits.deals / 1e8, evBB: 1.5 }], errors: [],
      coverage: { status: 'exact', warnings: [{ code: 'model-assumption' }], quality: { visited: true, rowFound: true, keyFound: true, maxFallbackShare: 0.1 } }, reproducibility: { specSha256: 's'.repeat(64) }, resources: { peakRssMiB: 50, rows: 7 }, gtoClaim: false, accuracyVerified: false }; } };
  const la = { analyze: async (rec, k, opt) => { calls.push(['linked', opt]); const t = train(opt.budgets.flop); opt.onEngineOutputs('train', Object.assign({ stage: 0, street: 'preflop' }, t)); tapAll(opt, Object.assign({ stage: 1, street: 'flop' }, t));
    const st = [{ index: 0, rangeFallbackMaxShare: o.rangeShare === undefined ? 0.05 : o.rangeShare }, { index: 1, rangeFallbackMaxShare: null }];
    if ((o.rangeShare || 0) > 0.25) return { resultClass: 'insufficiently-trained', actions: [], errors: [{ code: 'insufficiently-trained', message: 'range fallback' }], source: { kind: 'none', detail: { withheld: { actions: [{ id: 'check', kind: 'check', frequency: 1, evBB: 0 }] } } }, coverage: { warnings: [{ code: 'range-fallback' }], quality: { qualityClass: 'insufficiently-trained', checks: [] } }, linked: { stages: st }, gtoClaim: false, accuracyVerified: false };
    return { resultClass: 'approximate', actions: [{ id: 'check', kind: 'check', frequency: 1, evBB: 0.5 }], errors: [], source: { kind: 'native-calculation' }, coverage: { warnings: [], quality: { qualityClass: 'approximate', qualityClassification: { rule: 'R5' }, checks: [{ id: 'row-trained', status: 'PASS', measured: { a: 1 } }, { id: 'ev-ci95', status: 'FAIL', measured: 0.5, threshold: 0.4 }] } }, linked: { stages: st }, gtoClaim: false, accuracyVerified: false }; } };
  return { a64, la, calls };
}

test('M6.5 C 62: runEntries with fake analyzers - the per-entry record, hu-dcfr NOT RUN, the hu-mccfr comparison row, resume', async () => {
  const dir = tmp(), out = path.join(dir, 'run.jsonl');
  try {
    const cd = D.loadCells(), cells = cd.cells.filter((x) => ['C:t8:25bb:facing-3bet', 'B:t8:25bb:flop:3bet:facing-bet', 'B:t8:25bb:flop:multiway:first'].includes(x.id));
    const entries = D.entriesOf(cells, [100000, 200000]), f = fakes({});
    assert.equal(entries.length, (1 + 3 + 2) * 2);
    const n = await D.runEntries(entries, { out, analyzer64: f.a64, linked: f.la, engine: { huSolver: false }, threads: 1, memMiB: 2048, evSamples: 2000 });
    assert.equal(n, 10);
    const rows = D.readJsonl(out); assert.equal(rows.length, 12);
    const nr = rows.filter((r) => !r.ran); assert.deepEqual(nr.map((r) => r.study), ['hu-dcfr', 'hu-dcfr']); assert.match(nr[0].reason, /^NOT RUN: the hu-dcfr route/);
    const pr = rows.find((r) => r.id === 'C:t8:25bb:facing-3bet' && r.budget === 100000);
    assert.equal(pr.usable, true); assert.equal(pr.resultClass, 'approximate'); assert.equal(pr.dealsReached, 100000); assert.equal(pr.limitReached, false);
    assert.equal(pr.peakRssMiB, 110); assert.equal(pr.rows, 1000000); assert.equal(pr.hero.visited, true); assert.equal(pr.hero.rowFound, true); assert.equal(pr.hero.uniform, false); assert.equal(pr.hero.averagePresent, true); assert.match(pr.hero.note, /no visit count/);
    assert.equal(pr.evStatus, 'completed'); assert.equal(pr.evCi95HalfMaxBB, (() => { const e = read('mw3-ev-root-sampled.json'), rws = e.range ? [e.range] : e.hands; let m = 0; for (const r of rws) for (const c of r.ci95 || []) m = Math.max(m, (c[1] - c[0]) / 2); return Math.round(m * 1e4) / 1e4; })());
    assert.equal(pr.continuationFallbackShare, 0.1); assert.equal(pr.rangeFallbackMaxShare, null);
    assert.equal(pr.quality.checks.length, Object.values(Q.CHECKS).length, 'preflop-rooted: the one-run checks from the captured outputs');
    assert.equal(pr.reasonUnresolved, null); assert.equal(pr.gtoClaim, false); assert.equal(pr.accuracyVerified, false);
    const hm = rows.find((r) => r.study === 'hu-mccfr' && r.budget === 200000); assert.equal(hm.ran, true); assert.match(hm.label, /NOT the hu-dcfr route/);
    const lk = f.calls.filter((c) => c[0] === 'linked');
    assert.deepEqual(lk.map((c) => c[1].huFallback || null), ['mw-mccfr', 'mw-mccfr', null, null]);
    for (const c of lk) { assert.deepEqual(c[1].budgets, { preflop: c[1].budgets.flop, flop: c[1].budgets.flop, turn: c[1].budgets.flop, river: c[1].budgets.flop }); assert.equal(c[1].qualityGate, 'record'); assert.equal(c[1].limits.threads, 1); assert.equal(c[1].limits.memMiB, 2048); }
    const pf = rows.find((r) => r.study === 'postflop-rooted' && r.budget === 100000); assert.equal(pf.rangeFallbackMaxShare, 0.05); assert.equal(pf.stagesTrained.length, 2); assert.equal(pf.quality.rule, 'R5');
    // resume: nothing again
    const g = fakes({}); assert.equal(await D.runEntries(entries, { out, analyzer64: g.a64, linked: g.la, engine: {}, threads: 1, memMiB: 2048, evSamples: 2000 }), 0); assert.equal(g.calls.length, 0);
    // budget stability over B -> 2B from the recorded rows
    const conv = D.convergence(rows.filter((r) => r.id === 'C:t8:25bb:facing-3bet' && r.study === 'preflop-rooted'));
    assert.equal(conv.firstUsableBudget, 100000); assert.equal(conv.pairs.length, 1); assert.equal(conv.pairs[0].status, 'PASS'); assert.equal(conv.pairs[0].measured, 0.001);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.5 C 62: unresolved reasons - table limit, range fallback, unvisited node, missing row, uniform row', async () => {
  const dir = tmp();
  try {
    const cd = D.loadCells(), pre = cd.cells.filter((x) => x.id === 'C:t8:25bb:facing-3bet'), mw = cd.cells.filter((x) => x.id === 'B:t8:25bb:flop:multiway:first');
    const o1 = path.join(dir, 'a.jsonl'), f1 = fakes({ limitAt: 731132 });
    await D.runEntries(D.entriesOf(pre, [1000000]), { out: o1, analyzer64: f1.a64, linked: f1.la, engine: {}, threads: 1, memMiB: 2048, evSamples: 2000 });
    const [l] = D.readJsonl(o1); assert.equal(l.usable, false); assert.equal(l.limitReached, true); assert.equal(l.dealsReached, 731132); assert.equal(l.peakRssMiB, 1900);
    assert.match(l.reasonUnresolved, /table limit at 731132 deals \(memory argument 2048 MiB\)/);
    const o2 = path.join(dir, 'b.jsonl'), f2 = fakes({ rangeShare: 0.4 });
    await D.runEntries(D.entriesOf(mw, [100000], ['postflop-rooted']), { out: o2, analyzer64: f2.a64, linked: f2.la, engine: {}, threads: 1, memMiB: 2048, evSamples: 2000 });
    const [r] = D.readJsonl(o2); assert.equal(r.usable, false); assert.equal(r.actionsWithheld, true); assert.match(r.reasonUnresolved, /uniform-fallback share of 0\.4 \(> 0\.25\) at stage 0/);
    const base = { ran: true, usable: false, budget: 250000, memMiB: 2048, hero: {} };
    assert.match(D.reasonOf(Object.assign({}, base, { hero: { visited: false } })), /never visited in 250000 deals/);
    assert.match(D.reasonOf(Object.assign({}, base, { hero: { visited: true, unvisitedChildSlots: [2, 3] } })), /slots 2, 3/);
    assert.match(D.reasonOf(Object.assign({}, base, { hero: { visited: true, rowFound: false, keyFound: false } })), /key was never created/);
    assert.match(D.reasonOf(Object.assign({}, base, { hero: { visited: true, rowFound: false, keyFound: true } })), /has a key but no stored row/);
    assert.match(D.reasonOf(Object.assign({}, base, { hero: { visited: true, rowFound: true, uniform: true } })), /exactly uniform/);
    assert.match(D.reasonOf(Object.assign({}, base, { hero: { visited: true, rowFound: true, averagePresent: false } })), /stored row but no average strategy/);
    assert.match(D.reasonOf(Object.assign({}, base, { error: 'no-strategy-row', hero: { visited: true, rowFound: true, uniform: null } })), /stored row but no average strategy/, 'rows recorded before averagePresent existed');
    assert.equal(D.reasonOf({ ran: false, reason: 'NOT RUN: x' }), 'NOT RUN: x'); assert.equal(D.reasonOf({ ran: true, usable: true }), null);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.5 C 62: the report - tally, reasons, per-cell budgets, the cost estimate (labelled extrapolation), the limit check table', () => {
  const cd = D.loadCells(), cells = cd.cells.filter((x) => ['C:t8:25bb:facing-3bet', 'B:t8:25bb:flop:multiway:first'].includes(x.id));
  const lines = [
    { id: 'C:t8:25bb:facing-3bet', study: 'preflop-rooted', budget: 100000, ran: true, usable: false, wallMs: 1000, reasonUnresolved: 'the hero hand has no stored row (its key was never created)', hero: { visited: true, rowFound: false, keyFound: false }, budget: 100000, quality: { qualityClass: 'insufficiently-trained' }, peakRssMiB: 300, dealsReached: 100000 },
    { id: 'C:t8:25bb:facing-3bet', study: 'preflop-rooted', budget: 250000, ran: true, usable: true, wallMs: 2500, quality: { qualityClass: 'approximate' }, actions: [{ id: 'f', frequency: 0.5 }], peakRssMiB: 600 },
    { id: 'B:t8:25bb:flop:multiway:first', study: 'postflop-rooted', budget: 100000, ran: true, usable: true, wallMs: 4000, quality: { qualityClass: 'approximate' } },
  ];
  const lc = { spot: 'fi', specSha256: 'f'.repeat(64), deals: 1000000, memMiB: 2048, threads: 1, runs: [{ engine: '5.35', build: '2e68f567199245a4', programSha256: '2'.repeat(64), completed: false, dealsReached: 731132, rows: 1, tableMiB: 1, peakRssMiB: 1, wallSeconds: 1 }] };
  const rep = D.buildReport(lines, { source: 'x', cells }, { planBudgets: [100000, 1000000], limitCheck: lc });
  assert.equal(rep.gtoClaim, false); assert.equal(rep.accuracyVerified, false);
  assert.deepEqual(rep.tally['preflop-rooted @ 100000'], { entries: 1, ran: 1, usable: 0, usableWithQuality: 0, notRun: 0, limitReached: 0 });
  assert.equal(rep.tally['preflop-rooted @ 250000'].usableWithQuality, 0, 'a row without the field and without recorded checks is not counted as passing them');
  assert.equal(rep.run.source, 'defaults (no entry records its limits)');
  assert.equal(rep.reasons['preflop-rooted: the hero hand has no stored row (its key was never created)'], 1);
  const pc = rep.perCell.find((x) => x.id === 'C:t8:25bb:facing-3bet'); assert.equal(pc.convergence.firstUsableBudget, 250000); assert.deepEqual(pc.budgets.map((b) => b.budget), [100000, 250000]);
  // cost: preflop cell 2.5 s per 250k = 1e-2 ms per deal; multiway preflop-rooted has no rate of its own and none on its street -> the
  // preflop-rooted rate of the other streets (labelled entriesWithOtherStreetRate)
  assert.equal(rep.cost.entries, 2 + 2 * 2); assert.match(rep.cost.method, /linear extrapolation/);
  assert.equal(rep.cost.entriesWithoutRate, 0); assert.equal(rep.cost.entriesWithOtherStreetRate, 2);
  const want = (0.01 * 1100000 * 2 + (4000 / 100000) * 1100000) / 3600000; assert.equal(rep.cost.estimatedWallHours, Math.round(want * 10) / 10);
  const md = D.renderMarkdown(rep); assert.match(md, /## 731,132-deal limit check/); assert.match(md, /\| 5\.35 \| 2e68f567199245a4 \|/); assert.match(md, /extrapolation, not measured/); assert.ok(/^[\x00-\x7f]*$/.test(md));
});

test('M6.5 C 62: REAL 5.36 - one preflop-rooted entry at 100,000 deals (1 thread, 2048 MiB)', { skip: NO36, timeout: 900000 }, async () => {
  const EM = require('../analysis/engine-manager.cjs'), A = require('../analysis/analyzer.cjs'), LA = require('../analysis/linked-analyzer.cjs');
  const dir = tmp(), data = path.join(dir, 'data'), work = path.join(dir, 'work'); fs.mkdirSync(data); fs.mkdirSync(work);
  try {
    const mgr = EM.createManager({ root: ROOT, dataDir: data, workBase: work, env: process.env });
    const a64 = A.createAnalyzer65({ engineManager: mgr, root: ROOT, workBase: work, cache: false }), la = LA.createLinkedAnalyzer({ engineManager: mgr, root: ROOT, workBase: work });
    const out = path.join(dir, 'r.jsonl'), cd = D.loadCells();
    try { await D.runEntries(D.entriesOf(cd.cells.filter((x) => x.id === 'C:t8:25bb:facing-3bet'), [100000]), { out, analyzer64: a64, linked: la, engine: { huSolver: false }, threads: 1, memMiB: 2048, evSamples: 2000 }); } finally { a64.close(); la.close(); }
    const [r] = D.readJsonl(out);
    assert.equal(r.ran, true); assert.equal(r.dealsReached, 100000); assert.ok(r.peakRssMiB > 0); assert.ok(r.rows > 0);
    assert.ok(r.usable || typeof r.reasonUnresolved === 'string' && r.reasonUnresolved.length > 10, 'usable, or a specific reason');
    assert.ok(r.quality && r.quality.checks.length > 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.5 C 62 fix pass: effective --mem / --threads recorded (C-R8), usable with quality checks (C-R2), ICM EV unit (C-R1), --run-hu with huSolver (C-R9)', async () => {
  const dir = tmp();
  try {
    const cd = D.loadCells(), pre = cd.cells.filter((x) => x.id === 'C:t8:25bb:facing-3bet'), mw = cd.cells.filter((x) => x.id === 'B:t8:25bb:flop:multiway:first'), hu = cd.cells.filter((x) => x.id === 'B:t8:25bb:flop:3bet:facing-bet');
    // C-R8: --mem 1024 --threads 2 reach the analyzer AND the entry, the reason text and the report
    const o1 = path.join(dir, 'm.jsonl'), f1 = fakes({ limitAt: 50000 });
    await D.runEntries(D.entriesOf(pre, [100000]), { out: o1, analyzer64: f1.a64, linked: f1.la, engine: {}, threads: 2, memMiB: 1024, evSamples: 500 });
    assert.equal(f1.calls[0][1].limits.memMiB, 1024); assert.equal(f1.calls[0][1].limits.threads, 2);
    const [l] = D.readJsonl(o1); assert.equal(l.memMiB, 1024); assert.equal(l.threads, 2); assert.equal(l.evSamples, 500);
    assert.match(l.reasonUnresolved, /table limit at 50000 deals \(memory argument 1024 MiB\)/);
    const rep = D.buildReport(D.readJsonl(o1), { source: 'x', cells: pre }, {});
    assert.deepEqual([rep.run.source, rep.run.memMiB, rep.run.threads, rep.run.evSamples], ['the entries', 1024, 2, 500]);
    assert.match(D.renderMarkdown(rep), /at 2 thread\(s\), memory 1024 MiB/);
    assert.equal(D.buildReport([], { source: 'x', cells: pre }, { run: { threads: 1, memMiB: 768 } }).run.memMiB, 768);
    // C-R2: the fake linked result has an ev-ci95 FAIL: usable by the T rule, not with the quality checks
    const o2 = path.join(dir, 'q.jsonl'), f2 = fakes({});
    await D.runEntries(D.entriesOf(mw, [100000], ['postflop-rooted']), { out: o2, analyzer64: f2.a64, linked: f2.la, engine: {}, threads: 1, memMiB: 2048, evSamples: 2000 });
    const [q] = D.readJsonl(o2); assert.equal(q.usable, true); assert.equal(q.usableWithQuality, false); assert.equal(q.evUnit, 'BB');
    const t2 = D.buildReport([q], { source: 'x', cells: mw }, {}).tally['postflop-rooted @ 100000']; assert.equal(t2.usable, 1); assert.equal(t2.usableWithQuality, 0);
    // C-R1: an ICM EV (payout units) is not labelled bb
    const icm = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m65/coverage/ev-icm-C-t6-10bb-facing-jam.json'), 'utf8')).evOutput;
    const e = D.summariseEntry({ id: 'x', study: 'preflop-rooted', budget: 1000 }, { source: { kind: 'native-calculation' }, actions: [{ id: 'fold', frequency: 1 }], errors: [], coverage: { warnings: [], quality: {} } }, { trains: [], ev: icm }, 'v1', 5, null, { memMiB: 512, threads: 1 });
    assert.equal(e.evUnit, 'payout units'); assert.equal(e.evCi95HalfMaxBB, null); assert.ok(e.evCi95HalfMax > 1, 'kept in its own unit'); assert.equal(e.memMiB, 512);
    // C-R9: --run-hu with an engine that lists huSolver: the hu-dcfr entry is RUN (no huFallback), with the budget meaning recorded
    const o3 = path.join(dir, 'h.jsonl'), f3 = fakes({});
    await D.runEntries(D.entriesOf(hu, [100000], ['hu-dcfr']), { out: o3, analyzer64: f3.a64, linked: f3.la, engine: { huSolver: true }, runHu: true, threads: 1, memMiB: 2048, evSamples: 2000 });
    assert.equal(f3.calls.length, 1); assert.equal(f3.calls[0][0], 'linked'); assert.equal(f3.calls[0][1].huFallback, undefined);
    assert.deepEqual(f3.calls[0][1].budgets, { preflop: 100000, flop: 100000, turn: 100000, river: 100000 });
    const [h] = D.readJsonl(o3); assert.equal(h.ran, true); assert.equal(h.study, 'hu-dcfr'); assert.equal(h.budgetMeaning, D.HU_DCFR_BUDGET); assert.match(D.HU_DCFR_BUDGET, /maxIter 1000/);
    // --run-hu, engine without huSolver: still NOT RUN
    const o4 = path.join(dir, 'h2.jsonl');
    await D.runEntries(D.entriesOf(hu, [100000], ['hu-dcfr']), { out: o4, analyzer64: f3.a64, linked: f3.la, engine: { huSolver: false }, runHu: true, threads: 1, memMiB: 2048, evSamples: 2000 });
    assert.match(D.readJsonl(o4)[0].reason, /does not list capabilities\.huSolver/);
    // C-R3: several limit-check spots in one report
    const run = (eng, d) => ({ engine: eng, build: 'b', programSha256: 'p'.repeat(64), completed: false, dealsReached: d, rows: 16777206, tableMiB: 1711.126, peakRssMiB: 1760.4, wallSeconds: 1 });
    const lc = { format: 'eightmax-workbench-limit-checks', checks: [{ spot: 'A:c8:100bb:BB:first-in', specSha256: 'a'.repeat(64), deals: 500000, memMiB: 2048, runs: [run('5.35', 226090), run('5.36', 379063)] }, { spot: 'fi', specSha256: 'f'.repeat(64), deals: 1000000, memMiB: 2048, runs: [run('5.35', 731132)] }] };
    assert.equal(D.limitChecksOf([lc, lc.checks[1]]).length, 3);
    const md = D.renderMarkdown(D.buildReport([], { source: 'x', cells: pre }, { limitCheck: lc }));
    assert.match(md, /\| A:c8:100bb:BB:first-in \(spec `aaaaaaaaaaaa\.\.\.`\) \| 500000 \| 2048 \| 5\.36 \| b \|/); assert.match(md, /\| 23\.999999 \|/, 'log2 of 2^24 - 10 rows');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.5 C 62 fix pass: --run-hu end to end through the engine manager with fake-hu.sh (lists huSolver): the hu-dcfr entry runs', { skip: process.platform === 'win32' ? 'the fake engines are /bin/sh scripts' : false, timeout: 300000 }, async () => {
  const fake = path.join(ROOT, 'tests/fixtures/m65/fake-engines/fake-hu.sh'), crypto = require('node:crypto');
  const dir = tmp(), out = path.join(dir, 'hu.jsonl'), keep = { a: process.env.EIGHTMAX_M65_MWCLI, b: process.env.EIGHTMAX_M65_MWCLI_SHA256 };
  process.env.EIGHTMAX_M65_MWCLI = fake; process.env.EIGHTMAX_M65_MWCLI_SHA256 = crypto.createHash('sha256').update(fs.readFileSync(fake)).digest('hex');
  try {
    const o = [], code = await D.main(['--out', out, '--ids', 'B:t8:25bb:flop:3bet:facing-bet', '--studies', 'hu-dcfr', '--budgets', '100000', '--run-hu', '--mem', '1024', '--data', path.join(dir, 'data'), '--report', path.join(dir, 'r.json'), '--quiet'], { out: (t) => o.push(t), err: () => {} });
    assert.equal(code, 0, o.join(''));
    const [r] = D.readJsonl(out);
    assert.equal(r.ran, true, 'run, not NOT RUN: the engine lists capabilities.huSolver'); assert.equal(r.study, 'hu-dcfr'); assert.equal(r.usable, false); assert.ok(r.error);
    assert.equal(r.memMiB, 1024); assert.equal(r.budgetMeaning, D.HU_DCFR_BUDGET); assert.equal(r.stagesTrained[0].ok, false, 'fake-hu.sh refuses the stage-0 training (it only answers the --hu-* verbs of one cfg)');
    const rep = JSON.parse(fs.readFileSync(path.join(dir, 'r.json'), 'utf8')); assert.equal(rep.engine.huSolver, true); assert.equal(rep.run.memMiB, 1024); assert.equal(rep.run.source, 'this run (command line)');
  } finally {
    if (keep.a === undefined) delete process.env.EIGHTMAX_M65_MWCLI; else process.env.EIGHTMAX_M65_MWCLI = keep.a;
    if (keep.b === undefined) delete process.env.EIGHTMAX_M65_MWCLI_SHA256; else process.env.EIGHTMAX_M65_MWCLI_SHA256 = keep.b;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
