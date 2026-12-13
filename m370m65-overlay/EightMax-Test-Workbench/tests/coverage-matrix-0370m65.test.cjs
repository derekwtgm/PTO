'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.5 (package C): the static coverage matrix tools/coverage-matrix-0370m65.cjs (no engine,
// no training): engine features from a recorded 5.36 --capabilities file and from the 5.35 legacy profile, the simulator defaults,
// the classification of chosen cells on every dimension, the code locations, determinism, and the command line.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const CM = require('../tools/coverage-matrix-0370m65.cjs'), EM = require('../analysis/engine-manager.cjs');
const CAPS = JSON.parse(fs.readFileSync(path.join(ROOT, CM.DEFAULT_CAPS), 'utf8'));
const F36 = CM.featuresOf(CAPS), F35 = CM.featuresOf(EM.LEGACY_PROFILES['2e68f567199245a4']);
const FHU = Object.assign({}, F36, { huSolver: true });   // static what-if: an engine that lists the S2 verbs

let EVAL = null;
const evalDims = () => { if (!EVAL) { const m = CM.buildMatrix({ dims: ['straddle', 'rake', 'icm', 'side-pot', 'bb-ante', 'live'] }); EVAL = { m, ev: CM.evaluateMatrix(m, F36) }; } return EVAL; };
const cell = (id) => { const c = evalDims().ev.cells.find((x) => x.id === id); assert.ok(c, 'cell ' + id); return c; };

test('M6.5 C matrix: exports, dimensions, the recorded 5.36 capabilities and the 5.35 legacy profile', () => {
  assert.ok(Object.isFrozen(CM));
  assert.deepEqual(CM.DIMENSIONS, ['m64', 'stack', 'bb-defence', 'pot-type', 'postflop-pot', 'live', 'sizes', 'bb-ante', 'side-pot', 'icm', 'straddle', 'rake', 'all-in']);
  assert.deepEqual(CM.CLASSES, ['exact', 'precomputed', 'approximate', 'unsupported']);
  assert.deepEqual(CM.STACKS_NEW, [12, 35, 60, 150, 200]);
  assert.equal(CAPS.format, 'eightmax-solver-capabilities'); assert.equal(CAPS.build, 'ef359583d4288fdc');
  assert.equal(F36.huSolver, false, 'the 5.36 build used here lists no huSolver (the S2 verbs)');
  assert.equal(F36.postflopRoot, true); assert.equal(F36.weightedRanges, true); assert.equal(F36.maxSeats, 8); assert.equal(F36.icmMaxPlayers, 16); assert.deepEqual(F36.straddleBB, [2]);
  assert.deepEqual(F36.specProtocols, [1, 3, 4, 5]);
  assert.equal(F35.postflopRoot, true); assert.equal(F35.huSolver, false); assert.equal(F35.reservedTables, false); assert.equal(F35.rangesVerb, false); assert.equal(F35.icmMaxPlayers, 16); assert.match(F35.source, /legacy profile/);
  assert.equal(CM.featuresOf({ huSolver: { verbs: ['--hu-solve', '--hu-node'] } }).huSolver, true);
  assert.equal(CM.featuresOf({ huSolver: { verbs: ['--hu-node'] } }).huSolver, false, 'huSolver needs the --hu-solve verb');
});

test('M6.5 C matrix: simulator defaults (tournament SB 0.5, BB 1, ante 0.1 individual, pot 2.3 at 8-max first in; cash 1.5)', () => {
  const d = CM.checkDefaults();
  assert.deepEqual(d.map((x) => x.format), ['tournament-8max', 'tournament-6max', 'cash-8max', 'cash-6max']);
  for (const x of d) assert.equal(x.ok, true, JSON.stringify(x));
  assert.equal(d[0].got.pot, 2.3); assert.equal(d[0].got.sb, 0.5); assert.equal(d[0].got.ante, 0.1); assert.equal(d[0].got.anteType, 'individual'); assert.equal(d[0].got.bbChips, 100);
  assert.equal(d[1].got.pot, 2.1); assert.equal(d[2].got.pot, 1.5); assert.equal(d[2].got.anteType, 'none');
});

test('M6.5 C matrix: every built cell reconstructs, replays and cross-checks; ids are unique; nothing produced outside the simulator', () => {
  const { m, ev } = evalDims(), s = CM.summarise(ev, F36);
  assert.equal(new Set(m.cells.map((c) => c.id)).size, m.cells.length);
  assert.deepEqual(s.problems, []); assert.equal(s.totals.error, 0);
  assert.equal(s.totals.replayOk, m.cells.length); assert.equal(s.totals.crossCheckOk, m.cells.length);
  for (const c of ev.cells) { assert.ok(CM.CLASSES.includes(c.status), c.id); if (c.status === 'unsupported' || c.status === 'approximate') assert.ok(c.unsupported && c.unsupported.code, c.id); }
  for (const c of ev.cells.filter((x) => x.status === 'approximate')) assert.ok(c.approximate.length > 0 && c.approximate.every((a) => typeof a.label === 'string' && a.label.length > 10), c.id);
  // the dimensions the simulator cannot produce are listed as unsupported with a location in the tree; one the simulator CAN produce but
  // the recorder does not exercise (rake caps by players) is NOT RUN, not unsupported (fix pass C-R7)
  const np = new Map(m.notProduced.map((x) => [x.id, x])), nr = new Map(m.notRun.map((x) => [x.id, x]));
  assert.deepEqual([...np.keys()].sort(), ['X:icm:c8', 'X:rake:c8:rake-above-10pct', 'X:rake:t8:tournament-rake', 'X:straddle:c8:11bb', 'X:straddle:t8:2bb']);
  assert.deepEqual([...nr.keys()], ['X:rake:c8:caps-by-players']); assert.equal(nr.get('X:rake:c8:caps-by-players').status, 'NOT RUN'); assert.match(nr.get('X:rake:c8:caps-by-players').reason, /^NOT RUN, not unsupported/);
  for (const id of ['X:straddle:t8:2bb', 'X:straddle:c8:11bb', 'X:rake:c8:rake-above-10pct', 'X:rake:c8:caps-by-players', 'X:rake:t8:tournament-rake', 'X:icm:c8']) {
    const x = np.get(id) || nr.get(id); assert.ok(x, id); assert.match(x.location, /^(src|tools)\/[a-z0-9-]+\.(js|cjs):\d+$/, id + ' ' + x.location);
    const [file, line] = x.location.split(':'); assert.ok(fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n')[Number(line) - 1].length > 0);
  }
});

test('M6.5 C matrix: straddle - 2 bb exact (preflop), 3 / 5 / 10 bb unsupported-cash-feature with the translator location', () => {
  const e = cell('D:straddle:c8:100bb:2bb:BTN:first-in'); assert.equal(e.status, 'exact'); assert.deepEqual(e.exactBy, ['native']); assert.equal(e.native.route, 'preflop-mccfr');
  assert.equal(e.defaultPathClass, 'trained', 'no chart for a straddle: a native training follows'); assert.equal(CM.defaultPathClass({ status: 'exact', street: 'preflop', chart: { ok: true } }), 'precomputed');
  assert.equal(CM.defaultPathClass({ status: 'approximate', street: 'flop', chart: { ok: false } }), 'unsupported', 'opt-in only');
  for (const amt of [3, 5, 10]) {
    const u = cell('D:straddle:c8:100bb:' + amt + 'bb:BTN:first-in'); assert.equal(u.status, 'unsupported'); assert.equal(u.unsupported.code, 'unsupported-cash-feature');
    assert.match(u.unsupported.reason, new RegExp('only a 2 bb straddle \\(this hand: ' + amt + ' bb\\)')); assert.match(u.unsupported.location, /src\/solver-translate-535\.js:\d+ \(straddle\)/);
  }
  // a flop in a 2 bb straddled pot (heads-up): approximate only through the labelled MCCFR fallback
  const f = cell('D:straddle:c8:100bb:2bb:flop-single-raised-first'); assert.equal(f.status, 'approximate'); assert.deepEqual(f.approximate.map((a) => a.kind), ['hu-mccfr-fallback']);
});

test('M6.5 C matrix: rake - no-flop-no-drop structures exact; flop-drop refused (unsupported-cash-feature); caps-by-players not produced', () => {
  for (const rk of ['std-5pct-cap3', 'uncapped-5pct', '4pct-cap2', '3pct-cap1', '10pct-cap4']) assert.equal(cell('D:rake:c8:100bb:' + rk + ':BTN-first-in').status, 'exact', rk);
  const fd = cell('D:rake:c8:100bb:flop-drop-5pct-cap3:BTN-first-in'); assert.notEqual(fd.status, 'exact'); assert.equal(fd.unsupported.code, 'unsupported-cash-feature');
  const fd3 = cell('D:rake:c8:100bb:flop-drop-5pct-cap3:river:3-live:facing-bet'); assert.equal(fd3.status, 'unsupported'); assert.match(fd3.unsupported.reason, /^stage 0: /, 'the linked chain refuses at stage 0');
  const ok3 = cell('D:rake:c8:100bb:std-5pct-cap3:river:3-live:facing-bet'); assert.equal(ok3.status, 'exact'); assert.equal(ok3.native.route, 'mw-mccfr-postflop'); assert.equal(ok3.chain.ok, true);
  assert.deepEqual(ok3.chain.stages.map((s) => s.street), ['preflop', 'flop', 'turn']);
});

test('M6.5 C matrix: ICM - up to 16 players exact preflop; 17+ refused unsupported-payoff (chart approximation labelled); postflop ICM refused', () => {
  for (const n of [8, 9, 12, 16]) assert.equal(cell('D:icm:t8:' + n + '-left:BB-facing-co-open').status, 'exact', n + ' players');
  for (const n of [17, 20, 50, 100]) {
    const c = cell('D:icm:t8:' + n + '-left:BB-facing-co-open'); assert.equal(c.unsupported.code, 'unsupported-payoff'); assert.match(c.unsupported.reason, new RegExp('ICM over ' + n + ' players \\(the engine takes at most 16\\)'));
    assert.ok(c.status === 'approximate' ? c.approximate.every((a) => a.kind === 'chart-approximation' && /payoff ICM requested/.test(a.label)) : c.status === 'unsupported', c.id);
  }
  const pf = cell('D:icm:t8:8-left:flop-single-raised-first'); assert.equal(pf.status, 'unsupported'); assert.equal(pf.withHuSolver.code, 'unsupported-payoff');
});

test('M6.5 C matrix: live players - 3..6 postflop exact (linked MCCFR), 2 approximate (no huSolver), 7-8 unsupported-players; 7-8 preflop exact', () => {
  for (const k of [3, 4, 5, 6]) for (const st of ['flop', 'turn', 'river']) { const c = cell('D:live:t8:25bb:' + k + '-live:' + st + ':first'); assert.equal(c.status, 'exact', c.id); assert.equal(c.native.route, 'mw-mccfr-postflop'); assert.equal(c.decision.liveAtRoot, k); }
  const hu = cell('D:live:t8:25bb:2-live:flop:first'); assert.equal(hu.status, 'approximate'); assert.equal(hu.native.code, 'engine-feature-missing');
  assert.equal(hu.withHuSolver.ok, true); assert.match(hu.withHuSolver.note, /engine verb not available/); assert.equal(hu.huFallback.ok, true);
  for (const k of [7, 8]) { const c = cell('D:live:t8:25bb:' + k + '-live:flop:first'); assert.equal(c.status, 'unsupported'); assert.equal(c.unsupported.code, 'unsupported-players'); assert.match(c.unsupported.location, /src\/solver-translate-536\.js:\d+/); }
  for (const id of ['D:live:t8:25bb:7-live:preflop:bb-vs-open-5-calls', 'D:live:t8:25bb:8-live:preflop:bb-vs-open-6-calls', 'D:live:t8:25bb:8-live:preflop:bb-option-7-limps']) assert.equal(cell(id).status, 'exact', id);
  // with an engine that lists huSolver the same heads-up cell is exact (static what-if; the matrix itself uses the recorded capabilities)
  const m = CM.buildMatrix({ dims: ['live'] }), c2 = m.cells.find((x) => x.id === 'D:live:t8:25bb:2-live:flop:first');
  const w = CM.evaluateCell(c2, FHU); assert.equal(w.status, 'exact'); assert.equal(w.native.route, 'hu-dcfr');
});

test('M6.5 C matrix: side pots and antes - a short all-in seat stays exact; an ante paid short is refused (unsupported-ante-side-pot)', () => {
  for (const st of ['flop', 'turn', 'river']) assert.equal(cell('D:side-pot:t8:25bb:utg-3bb-allin:' + st + ':first').status, 'exact', st);
  const sa = cell('D:side-pot:t8:25bb:utg-short-of-ante:flop:first'); assert.equal(sa.status, 'unsupported'); assert.equal(sa.unsupported.code, 'unsupported-ante-side-pot');
  const bb = cell('D:bb-ante:t8:bb1.5-vs-25bb:BTN:facing-co-open'); assert.notEqual(bb.status, 'exact'); assert.equal(bb.unsupported.code, 'unsupported-ante-side-pot');
  assert.equal(cell('D:bb-ante:t8:25bb:CO:first-in').status, 'exact'); assert.equal(cell('D:bb-ante:t8:25bb:CO:first-in').decision.anteType, 'big-blind');
});

test('M6.5 C matrix: the 5.35 legacy profile classifies like 5.36 (postflop roots and ranges by --node) - no huSolver on either; an engine without postflopRoot refuses every postflop root', () => {
  const m = CM.buildMatrix({ dims: ['live'] }), by = (id) => m.cells.find((x) => x.id === id);
  for (const id of ['D:live:t8:25bb:8-live:preflop:bb-vs-open-6-calls', 'D:live:t8:25bb:3-live:flop:first', 'D:live:t8:25bb:2-live:turn:facing-bet']) assert.equal(CM.evaluateCell(by(id), F35).status, CM.evaluateCell(by(id), F36).status, id);
  const noPf = Object.assign({}, F36, { postflopRoot: false });
  const mw = CM.evaluateCell(by('D:live:t8:25bb:3-live:flop:first'), noPf); assert.notEqual(mw.status, 'exact'); assert.equal(mw.native.ok, false); assert.equal(mw.native.code, 'engine-feature-missing');
  assert.equal(mw.native64.ok, true, 'the 6.4 preflop-rooted translation of the same line still translates');
  assert.equal(CM.evaluateCell(by('D:live:t8:25bb:8-live:preflop:bb-vs-open-6-calls'), noPf).status, 'exact');
});

test('M6.5 C matrix: deterministic - the same cells give the same records and fingerprint; a capability change changes it', () => {
  const m = CM.buildMatrix({ dims: ['straddle'] }), a = CM.evaluateMatrix(m, F36), b = CM.evaluateMatrix(CM.buildMatrix({ dims: ['straddle'] }), F36);
  assert.equal(CM.fingerprint(a.cells), CM.fingerprint(b.cells));
  assert.deepEqual(a.cells.map((c) => c.recordKey), b.cells.map((c) => c.recordKey));
  const s3 = CM.evaluateMatrix(m, Object.assign({}, F36, { straddleBB: [] }));
  assert.notEqual(CM.fingerprint(s3.cells), CM.fingerprint(a.cells));
  assert.equal(s3.cells.find((c) => c.id === 'D:straddle:c8:100bb:2bb:BTN:first-in').native.code, 'engine-feature-missing', 'features.cash.straddleBB is applied');
});

test('M6.5 C matrix: the full matrix fingerprint (all dimensions, the recorded 5.36 capabilities)', { timeout: 600000 }, () => {
  const ev = CM.evaluateMatrix(CM.buildMatrix(), F36), s = CM.summarise(ev, F36);
  assert.deepEqual(s.problems, []);
  assert.equal(s.cells, 2776); assert.equal(s.skipped, 12); assert.equal(s.notProduced, 5); assert.equal(s.notRun, 1);
  // C-R6: the result class the default Workbench path gives (support class exact + exact preflop chart -> precomputed; the rest of exact -> trained)
  assert.deepEqual(s.defaultPath, { precomputed: 379, trained: 1595, unsupported: 802, error: 0 });
  assert.equal(s.defaultPath.precomputed, s.totals.exactAlsoChart); assert.equal(s.defaultPath.trained, s.totals.exact - s.totals.exactAlsoChart);
  for (const c of ev.cells) assert.ok(CM.DEFAULT_PATH_CLASSES.includes(c.defaultPathClass), c.id);
  assert.deepEqual({ exact: s.totals.exact, precomputed: s.totals.precomputed, approximate: s.totals.approximate, unsupported: s.totals.unsupported, error: s.totals.error }, { exact: 1974, precomputed: 0, approximate: 706, unsupported: 96, error: 0 });
  assert.equal(s.fingerprint, 'bdb6dd0c8657e672088527165ce62f0e619655996c56911891ad67279dc8e661');
  // the 1034 cells of 6.4 keep their ids and record keys
  const m64 = ev.cells.filter((c) => c.dimension === 'm64'); assert.equal(m64.length, 1034);
  assert.deepEqual(s.transition64, { 'native-ok (6.4) -> exact (6.5)': 826, 'native-ok (6.4) -> approximate (6.5)': 198, 'not-exact (6.4) -> unsupported (6.5)': 6, 'not-exact (6.4) -> approximate (6.5)': 4 });
  const md = CM.renderMarkdown(CM.reportJson(ev, F36, CM.DEFAULT_CAPS));
  assert.match(md, /No GTO percentage/); assert.ok(/^[\x00-\x7f]*$/.test(md), 'ASCII report');
  assert.match(md, /SUPPORT classes of the recorded line, NOT the result classes of design 0\.3 item 2/); assert.match(md, /\| 379 \| 1595 \| 802 \| 0 \|/); assert.match(md, /## Dimensions NOT RUN/);
});

test('M6.5 C matrix: command line - usage errors (exit 2), outputs refused inside the application folder, a small run', async () => {
  const sink = () => { const b = []; return { f: (t) => b.push(String(t)), text: () => b.join('') }; };
  const e1 = sink(); assert.equal(await CM.main(['--dims', 'nope'], { out: () => {}, err: e1.f }), 2); assert.match(e1.text(), /unknown dimension nope/);
  const e2 = sink(); assert.equal(await CM.main(['--legacy-535', '--engine'], { out: () => {}, err: e2.f }), 2);
  const e3 = sink(); assert.equal(await CM.main(['--dims', 'straddle', '--json', path.join(ROOT, 'm.json')], { out: () => {}, err: e3.f }), 2); assert.match(e3.text(), /outside the application folder/);
  assert.equal(fs.existsSync(path.join(ROOT, 'm.json')), false);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-cm-'));
  try {
    const o = sink(), j = path.join(dir, 'm.json'), md = path.join(dir, 'm.md');
    assert.equal(await CM.main(['--dims', 'straddle', '--json', j, '--md', md], { out: o.f, err: () => {} }), 0);
    assert.match(o.text(), /^RESULT: PASS coverage matrix - 46 cells/);
    const rep = JSON.parse(fs.readFileSync(j, 'utf8')); assert.equal(rep.gtoClaim, false); assert.equal(rep.accuracyVerified, false); assert.equal(rep.offlineOnly, true);
    assert.equal(rep.capabilitiesFrom, CM.DEFAULT_CAPS); assert.equal(rep.cells.length, 46);
    assert.match(fs.readFileSync(md, 'utf8'), /## Dimensions the simulator or the recorder cannot produce/);
    const o2 = sink(); assert.equal(await CM.main(['--dims', 'straddle', '--legacy-535', '--quiet', '--fingerprint'], { out: o2.f, err: () => {} }), 0); assert.match(o2.text(), /^[0-9a-f]{64}\n$/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
