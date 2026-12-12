'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.4: SOLVER COVERAGE of recorded decisions (Priority 4; tools/solver-coverage-0370m64.cjs).
//  - the deterministic scenario matrix covers 6-max and 8-max tournaments and cash, the hero in every position (BB included), stacks
//    5..100 BB, preflop / flop / turn / river, heads-up and multiway, all-in decisions (facing a jam, jam only, call is all-in), 3-bet and
//    4-bet pots, BB ante, straddle and rake (cash) and an ICM context;
//  - every cell is played on the real simulator, reconstructed with all cross-checks true and replayed; it is classified exact /
//    approximate / unsupported with codes and reasons, and the classification reproduces the committed summary (fingerprint);
//  - an approximate cell lists only the mapping it would need (never the chart's numbers); an unsupported cell names its codes;
//  - the committed report: the native subset covers every format x street x pot type, every position at 25 BB preflop and every stack
//    depth; no native result with a recommendation fails the decision validator (0 illegal recommendations);
//  - with the real EightMax 5.35 mwcli (EIGHTMAX_M64_MWCLI) two small native cells run end to end (skipped without it); an untrained
//    (exactly uniform) hero row is refused as strategy-not-trained and recommends nothing.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const C = require('../tools/solver-coverage-0370m64.cjs'), SI = require('../analysis/solver-identity.cjs');

const ROOT = path.join(__dirname, '..');
const SUMMARY = path.join(ROOT, 'examples', 'solver-analysis', 'coverage', 'coverage-summary.json');
const REPORT = path.join(ROOT, 'reports', '0.37.0-m64', 'coverage.json'), REPORT_MD = path.join(ROOT, 'reports', '0.37.0-m64', 'coverage.md');
const MW = process.env.EIGHTMAX_M64_MWCLI ? path.resolve(process.env.EIGHTMAX_M64_MWCLI) : null;
const REAL = !!(MW && fs.existsSync(MW) && crypto.createHash('sha256').update(fs.readFileSync(MW)).digest('hex') === SI.PINNED.linuxMwcli.sha256);

let EV = null, SUM = null;
const evaluated = () => { if (!EV) { EV = C.evaluateMatrix(C.buildMatrix()); SUM = C.summarise(EV); } return { ev: EV, sum: SUM }; };

test('the matrix is deterministic and covers every dimension asked for', () => {
  const a = C.buildMatrix(), b = C.buildMatrix();
  assert.equal(JSON.stringify(a), JSON.stringify(b), 'the same matrix every time (seeds from the cell ids)');
  const ids = new Set(a.cells.map((c) => c.id)); assert.equal(ids.size, a.cells.length, 'unique ids');
  assert.deepEqual(C.FORMATS.map((f) => f.id), ['tournament-8max', 'tournament-6max', 'cash-8max', 'cash-6max']);
  assert.deepEqual(C.STACKS, [5, 10, 15, 20, 25, 30, 40, 50, 75, 100]);
  for (const f of C.FORMATS) for (const S of C.STACKS) for (const pos of C.POSITIONS[f.n]) for (const sit of ['first-in', 'facing-open'])
    assert.ok(ids.has(['A', f.short, S + 'bb', pos, sit].join(':')), 'preflop grid ' + [f.short, S, pos, sit].join(' '));
  assert.ok(C.POSITIONS[8].includes('BB') && C.POSITIONS[6].includes('BB'));
  for (const f of C.FORMATS) for (const st of ['flop', 'turn', 'river']) for (const pt of C.POSTFLOP_POTS) assert.ok(a.cells.some((c) => c.format === f.id && c.street === st && c.potType === pt), [f.id, st, pt].join(' '));
  const feats = new Set(a.cells.flatMap((c) => c.features));
  for (const x of ['bb-ante', 'straddle', 'rake', 'icm', 'all-in', 'off-chart-size', 'open-limp', 'unequal-stacks']) assert.ok(feats.has(x), x);
  assert.ok(a.cells.some((c) => c.payoff === 'icm' && c.script.tournamentContext && c.script.tournamentContext.payouts), 'an ICM cell with payouts');
  assert.ok(a.cells.length >= 900, a.cells.length + ' cells');
});

test('offline: every cell reconstructs with all cross-checks, replays, and is classified with codes and reasons; it reproduces the committed summary', { timeout: 300000 }, () => {
  const { ev, sum } = evaluated();
  assert.deepEqual(sum.problems, [], 'no cell failed to play, reconstruct, cross-check or replay');
  assert.equal(sum.totals.crossCheckOk, sum.cells); assert.equal(sum.totals.replayOk, sum.cells); assert.equal(sum.totals.error, 0);
  assert.equal(sum.totals.exact + sum.totals.approximate + sum.totals.unsupported, sum.cells);
  for (const t of ['preflop', 'flop', 'turn', 'river', 'heads-up', 'multiway', 'unopened', 'single-raised', '3bet', '4bet', '5bet+', 'limped', 'facing-all-in', 'hero-all-in-only', 'call-is-all-in',
    'short-stack', 'bb-ante', 'straddle', 'rake', 'icm-context', 'tournament', 'cash', 'UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB']) assert.ok(sum.tagsCovered.includes(t), 'classify tag ' + t);
  for (const c of ev.cells) {
    if (c.status === 'exact') { assert.ok(c.exactBy.length >= 1, c.id); if (c.exactBy.includes('precomputed')) assert.ok(c.chart.ok && c.chart.chartId, c.id); if (c.exactBy.includes('native')) assert.equal(c.native.ok, true, c.id); }
    if (c.status !== 'exact') { assert.equal(c.chart.ok, false, c.id + ': no exact chart'); assert.ok(c.chart.code && c.chart.reasons.length, c.id + ': chart reasons'); assert.equal(c.native.ok, false, c.id); assert.ok(c.native.code && c.native.reason, c.id + ': native code and reason'); }
    if (c.status === 'approximate') {
      assert.ok(c.approximation.mapping.length >= 1 || c.approximation.payoffNote, c.id + ': the mapping (or the payoff replacement) is listed');
      assert.ok(c.approximation.chartId && c.approximation.rule, c.id + ': the chart it would map to and the rule');
    }
    if (c.status === 'unsupported') assert.ok(c.unsupported.codes.length >= 2, c.id);
    // never a chart's numbers for a situation that is not exact (and no numbers at all in the offline cells)
    assert.doesNotMatch(JSON.stringify(c), /"(frequency|frequencies|evBB|q63|range)"/, c.id);
  }
  // the refusals the matrix provokes on purpose
  const byId = new Map(ev.cells.map((c) => [c.id, c]));
  assert.equal(byId.get('C:c8:100bb:straddle-3bb:UTG+1-first-in').native.code, 'unsupported-cash-feature');
  assert.equal(byId.get('C:t8:100bb:nine-raises').native.code, 'unsupported-size');
  assert.equal(byId.get('C:t8:25bb:icm-20-left:facing-co-open').native.code, 'unsupported-payoff');
  assert.equal(byId.get('C:c8:100bb:rake-flop-drop:facing-btn-open').status, 'approximate');
  assert.equal(byId.get('C:t8:25bb:facing-co-open-offsize').chart.ok, false, 'the 2.5 BB open is not in the chart');
  assert.equal(byId.get('A:t8:25bb:BB:facing-co-open').chart.chartId, '8max-518@25', 'the 2.0 BB open is');
  // the committed summary (examples/solver-analysis/coverage) is reproduced bit for bit
  const committed = JSON.parse(fs.readFileSync(SUMMARY, 'utf8'));
  assert.equal(sum.fingerprint, committed.fingerprint, 'classification fingerprint');
  assert.equal(sum.recordKeysSha256, committed.recordKeysSha256, 'record keys');
  assert.deepEqual(sum.totals, committed.totals); assert.equal(sum.cells, committed.cells);
});

test('the committed coverage report: consistent with the matrix, honest, native subset complete, 0 illegal recommendations', () => {
  const { sum } = evaluated();
  const rep = JSON.parse(fs.readFileSync(REPORT, 'utf8'));
  assert.equal(rep.format, 'eightmax-workbench-solver-coverage'); assert.equal(rep.gtoClaim, false); assert.equal(rep.accuracyVerified, false); assert.equal(rep.offlineOnly, true);
  assert.equal(rep.summary.fingerprint, sum.fingerprint, 'the report belongs to this matrix');
  assert.ok(fs.statSync(REPORT).size < 2 * 1024 * 1024, 'the report stays small');
  const N = rep.native; assert.ok(N && N.cells.length > 0, 'the native subset was run');
  assert.equal(N.totals.illegalRecommendations, 0, 'no illegal recommendation');
  const byId = new Map(rep.cells.map((c) => [c.id, c]));
  for (const r of N.cells.filter((x) => x.ran)) {
    assert.equal(r.validatorOk, true, r.id + ': decision validator ' + r.validatorProblems);
    assert.equal(r.gtoClaim, false); assert.equal(r.accuracyVerified, false);
    if (r.recommendation) { assert.equal(r.status, 'exact', r.id); assert.deepEqual(r.illegalActions, [], r.id); assert.ok(Math.abs(r.actions.reduce((s, a) => s + a.frequency, 0) - 1) < 1e-6, r.id + ' frequencies sum to 1'); }
    else assert.ok(r.errors.length > 0, r.id + ': a result without actions names its reason');
    assert.ok(r.resources === null || r.resources.threadsRequested <= 2, 'threads <= 2');
  }
  for (const r of N.cells.filter((x) => !x.ran)) assert.match(r.reason, /not run|solver not available/, r.id);
  // the subset: every format x street x pot type at least once, every position at 25 BB preflop, every stack depth once
  const ran = N.cells.filter((x) => x.ran).map((x) => byId.get(x.id));
  for (const f of C.FORMATS) {
    for (const st of ['flop', 'turn', 'river']) for (const pt of C.POSTFLOP_POTS) assert.ok(ran.some((c) => c.format === f.id && c.street === st && c.potType === pt), 'native ' + [f.short, st, pt].join(' '));
    for (const pt of ['unopened', 'limped', 'single-raised', '3bet', '4bet', 'multiway']) assert.ok(ran.some((c) => c.format === f.id && c.street === 'preflop' && c.potType === pt), 'native preflop ' + f.short + ' ' + pt);
    for (const pos of C.POSITIONS[f.n]) assert.ok(ran.some((c) => c.format === f.id && c.street === 'preflop' && c.stackBB === 25 && c.heroPos === pos), 'native 25 BB ' + f.short + ' ' + pos);
  }
  for (const S of C.STACKS) assert.ok(ran.some((c) => c.stackBB === S), 'native stack ' + S);
  for (const feat of ['all-in', 'bb-ante', 'straddle', 'rake', 'icm']) assert.ok(ran.some((c) => c.features.includes(feat)), 'native ' + feat);
  const md = fs.readFileSync(REPORT_MD, 'utf8');
  for (const h of ['## 2. Totals', '## 3. Preflop grid', '## 4. Postflop grid', '## 6. Unsupported situations with reasons', '## 7. Approximate only', '## 8. Native calculations']) assert.ok(md.includes(h), h);
  assert.match(md, /No percentage of GTO is stated/);
});

test('real mwcli: two small native cells end to end, every result checked by the decision validator; an untrained (exactly uniform) row is refused, not shown', { skip: REAL ? false : 'EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35', timeout: 300000 }, async () => {
  const m = C.buildMatrix(), by = new Map(m.cells.map((c) => [c.id, c]));
  // at 20,000 deals the straddled cash cell's hero row holds only the engine's starting strategy (1/4 each): strategy-not-trained, no
  // recommendation; the BTN first-in cell is trained (Milestone 6.4 review: 14 of the first coverage run's 77 'exact' native results
  // were such uniform rows)
  const r = await C.runNative(by, ['A:t8:25bb:BTN:first-in', 'C:c8:100bb:straddle:UTG-facing-btn-open'], { deals: 20000, maxDeals: 20000, evSamples: 1000, threads: 2, memMiB: 1024 });
  assert.equal(r.identity.ok, true); assert.equal(r.identity.build, '2e68f567199245a4');
  assert.equal(r.totals.ran, 2); assert.equal(r.totals.illegalRecommendations, 0); assert.equal(r.totals.workDirRemoved, true); assert.equal(r.totals.notTrained, 1);
  const [btn, str] = r.cells;
  for (const c of r.cells) {
    assert.equal(c.validatorOk, true, c.id + ' ' + c.validatorProblems);
    assert.equal(c.resources.threadsRequested, 2); assert.ok(c.resources.threadsUsed >= 1 && c.resources.threadsUsed <= 2);
  }
  assert.equal(btn.status, 'exact', btn.id + ' ' + btn.errors); assert.ok(btn.actions.length >= 2);
  const f = btn.actions.map((a) => a.frequency); assert.ok(f.some((p) => Math.abs(p - 1 / f.length) > 1e-6), 'a trained row is not uniform');
  assert.equal(str.status, 'error'); assert.deepEqual(str.errors, ['strategy-not-trained']); assert.equal(str.recommendation, false); assert.deepEqual(str.actions, []);
});

test('command line: usage errors exit 2 before anything runs', async () => {
  const io = { out: () => {}, err: () => {} };
  assert.equal(await C.main(['bogus'], io), 2);
  assert.equal(await C.main(['run', '--threads', '4'], io), 2, 'threads above 2 are refused on this machine');
  assert.equal(await C.main(['run', '--mem-mib', '4096'], io), 2);
  assert.equal(await C.main(['run', '--deals', 'x'], io), 2);
  assert.equal(await C.main(['--out', path.join(require('node:os').tmpdir(), 'm64-never-written'), '--threads', '3'], io), 2, 'the runner form (--out D) keeps the machine limits');
  assert.equal(fs.existsSync(path.join(require('node:os').tmpdir(), 'm64-never-written')), false);
  assert.equal(await C.main([], io), 2, 'no verb and no --out');
});
