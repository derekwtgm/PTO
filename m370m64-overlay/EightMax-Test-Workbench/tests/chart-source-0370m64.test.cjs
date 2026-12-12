'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.4: precomputed strategies (analysis/chart-source.cjs) - exact-match chart lookups only.
// The pinned EightMax 5.35 chart files are checked and evaluated in a bare vm context; lookups are compared with an INDEPENDENT lookup
// (the solver-coverage study's bb_vs_open.js, outputs stored in tests/fixtures/m64/charts with their provenance); every configuration
// of the silent-substitution hazard (notes B 0.4) and every off-chart line is refused with its reasons; approximation only on request.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');

const ROOT = path.join(__dirname, '..');
const CS = require('../analysis/chart-source.cjs');
const RH = require('../src/recorded-hand.js');
const HR = require('../src/hand-replay.js');
const TOOL = require('../tools/chart-check-0370m64.cjs');
const FIX = path.join(__dirname, 'fixtures', 'm64', 'charts');
const rd = (f) => fs.readFileSync(f, 'utf8');
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

const SCEN = JSON.parse(rd(path.join(FIX, 'scenarios.json'))).scenarios;
const RECS = RH.parseJsonl(rd(path.join(FIX, 'hands.jsonl'))).records;
const dpOf = (id) => {
  const i = SCEN.findIndex((s) => s.id === id); assert.ok(i >= 0, 'scenario ' + id);
  const rec = RECS[i]; const dp = HR.decisionPoint(rec, rec.source.scenario.heroActionIndex); assert.equal(dp.ok, true, id + ' decision point'); return dp;
};
const exampleDp = (f) => {
  const rec = RH.parseJsonl(rd(path.join(ROOT, 'examples', 'solver-analysis', 'hands', f))).records[0];
  return HR.decisionPoint(rec, rec.source.scenario.heroActionIndex);
};
const scratch = (f) => JSON.parse(rd(path.join(FIX, f)));
const pct2 = (x) => (x * 100).toFixed(2);
const noMs = (r) => JSON.stringify(r, (k, v) => (k === 'ms' ? undefined : v));

// compares a lookup (with includeRange) with one record of the independent scratch lookup: totals and all 169 classes
function sameAsScratch(r, rec, what) {
  assert.deepEqual(r.actions.map((a) => a.label), rec.totals.map((t) => t.label), what + ' action labels');
  r.aggregate.frequencies.forEach((a, i) => assert.ok(Math.abs(a.frequency * 100 - rec.totals[i].pct) < 1e-6, what + ' range ' + a.label + ': ' + a.frequency * 100 + ' vs ' + rec.totals[i].pct));
  r.actions.forEach((a, i) => assert.ok(Math.abs(a.toBB == null ? 0 : a.toBB - rec.totals[i].to) < 1e-9 || a.kind === 'fold', what + ' size ' + a.label));
  let classes = 0;
  r.range.classes.forEach((name, k) => {
    const h = rec.hands[name]; assert.ok(h, what + ' class ' + name);
    for (let a = 0; a < r.actions.length; a++) {
      assert.ok(Math.abs(r.range.frequency[a][k] - h.freq[a]) <= 5e-7, what + ' ' + name + ' freq ' + a + ': ' + r.range.frequency[a][k] + ' vs ' + h.freq[a]);
      assert.ok(Math.abs(r.range.evBB[a][k] - h.ev[a]) <= 5.1e-7, what + ' ' + name + ' ev ' + a + ': ' + r.range.evBB[a][k] + ' vs ' + h.ev[a]);
    }
    classes++;
  });
  assert.equal(classes, 169);
}

test('the pinned chart files: constants = IDENTITY.json = disk; load() hashes them and evaluates them in a bare vm context, writing nothing', () => {
  const id = JSON.parse(rd(path.join(ROOT, 'solvers', 'eightmax-5.35', 'IDENTITY.json')));
  const listed = new Map(id.bundledFiles.map((f) => [f.path, f]));
  assert.equal(Object.keys(CS.PINNED_FILES).length, 15);
  for (const [f, v] of Object.entries(CS.PINNED_FILES)) {
    const disk = path.join(ROOT, CS.WEB_DIR, f);
    assert.equal(sha(disk), v.sha256, f + ' on disk'); assert.equal(fs.statSync(disk).size, v.bytes, f + ' size');
    assert.equal(listed.get('web/' + f).sha256, v.sha256, f + ' in IDENTITY.json'); assert.equal(listed.get('web/' + f).bytes, v.bytes);
  }
  // the hashes of notes B 1.2 for the two charts of the first integration test
  assert.equal(CS.PINNED_FILES['lib_deeplib.js'].sha256, '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383');
  assert.equal(CS.PINNED_FILES['lib_charts.js'].sha256, '807840ea7f3eff14b1075d271ea895aa226db31c766ea233030fbc30be73e319');
  assert.deepEqual(CS.identityProblems(ROOT), { present: true, problems: [] });
  const s = CS.load();
  assert.equal(s.ok, true, s.message);
  assert.equal(s.files.length, 13, 'core 6 + the 7 default chart files');
  for (const f of s.files) assert.equal(f.sha256, CS.PINNED_FILES[path.basename(f.file)].sha256);
  assert.match(s.context.hostGlobals, /^none/);
  assert.equal(s.identityRecordPresent, true);
  assert.deepEqual(CS.DEFAULT_LIBRARIES, ['8max-518', '8max-pushfold', '6max-518', '6max-535', '6max-pushfold', 'cash-528', 'cash-520']);
  // the module itself starts nothing, writes nothing and connects nowhere
  const code = rd(path.join(ROOT, 'analysis', 'chart-source.cjs')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  for (const w of ['child_process', 'writeFile', 'appendFile', 'mkdir', 'createWriteStream', 'unlink', "require('http", "require('net", 'fetch(', 'runInThisContext', 'eval(']) assert.ok(!code.includes(w), 'chart-source.cjs must not contain ' + w);
});

test('load() refuses a changed or missing chart file and an IDENTITY.json that disagrees (and lookup reports it, never throws)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'm64-charts-'));
  try {
    const web = path.join(tmp, 'web');
    fs.mkdirSync(web);
    for (const f of Object.keys(CS.PINNED_FILES)) fs.copyFileSync(path.join(ROOT, CS.WEB_DIR, f), path.join(web, f));
    assert.equal(CS.load({ webDir: web }).ok, true, 'an unchanged copy (a user-extracted 5.35 folder) loads');
    const p = path.join(web, 'lib_deeplib.js'), b = fs.readFileSync(p); const i = b.indexOf('"25":'); b[i + 1] = '3'.charCodeAt(0); fs.writeFileSync(p, b);
    const bad = CS.load({ webDir: web });
    assert.equal(bad.ok, false); assert.equal(bad.code, 'chart-file-hash-mismatch'); assert.match(bad.message, /lib_deeplib\.js/);
    const lk = CS.lookup(exampleDp('first-integration-bb-vs-co-open-2.0.jsonl'), { webDir: web });
    assert.equal(lk.ok, false); assert.equal(lk.code, 'chart-file-hash-mismatch'); assert.equal(lk.gtoClaim, false);
    fs.copyFileSync(path.join(ROOT, CS.WEB_DIR, 'lib_deeplib.js'), p);
    assert.equal(CS.load({ webDir: web }).ok, true, 'the restored file loads again');
    fs.unlinkSync(path.join(web, 'lib_charts.js'));
    assert.equal(CS.load({ webDir: web }).code, 'chart-file-missing');
    // a root whose IDENTITY.json names another sha256
    const root = path.join(tmp, 'app'), idDir = path.join(root, 'solvers', 'eightmax-5.35');
    fs.mkdirSync(idDir, { recursive: true });
    const id = JSON.parse(rd(path.join(ROOT, 'solvers', 'eightmax-5.35', 'IDENTITY.json')));
    id.bundledFiles.find((f) => f.path === 'web/lib_deeplib.js').sha256 = '0'.repeat(64);
    fs.writeFileSync(path.join(idDir, 'IDENTITY.json'), JSON.stringify(id));
    const r = CS.load({ root, webDir: path.join(ROOT, CS.WEB_DIR) });
    assert.equal(r.code, 'chart-identity-mismatch'); assert.match(r.problems.join(' '), /lib_deeplib\.js/);
    assert.equal(CS.load({ libraries: ['8max-999'] }).code, 'unknown-chart-library');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  assert.equal(fs.existsSync(tmp), false);
});

test('first integration, CO opens 2.0 BB: exact 5.18 chart, equal to the independent scratch lookup (range and all 169 classes)', () => {
  const dp = exampleDp('first-integration-bb-vs-co-open-2.0.jsonl');
  assert.equal(dp.actionIndex, 7); assert.equal(dp.hero.position, 'BB'); assert.deepEqual(dp.hero.cards, ['5d', '5h']);
  const r = CS.lookup(dp, { includeRange: true });
  assert.equal(r.ok, true, JSON.stringify(r.reasons));
  assert.equal(r.kind, 'precomputed-strategy'); assert.equal(r.exact, true); assert.equal(r.gtoClaim, false); assert.equal(r.accuracyVerified, false);
  const s = r.source;
  assert.equal(s.kind, 'precomputed-strategy'); assert.equal(s.library, '8max-518'); assert.equal(s.libraryGlobal, 'EM.DEEP_LIB'); assert.equal(s.depth, 25);
  assert.equal(s.model, '5.18'); assert.equal(s.file, 'solvers/eightmax-5.35/web/lib_deeplib.js'); assert.equal(s.sha256, CS.PINNED_FILES['lib_deeplib.js'].sha256);
  assert.equal(s.exploitability, 0.00132); assert.deepEqual(s.meta, { it: 675, ex: 0.00132 });
  assert.deepEqual(s.config, { n: 8, anteType: 'classic', ante: 0.1, sb: 0.5, bb: 1, stack: 25, sizes: { open: 2, sbOpen: 3, iso: 3, m3ip: 2.75, m3oop: 3.5, m4: 2.3 }, rake: null, straddle: false, payoff: 'chip-ev' });
  assert.match(s.label, /EightMax 5\.35 \/ chart 5\.18 \/ 8-max classic ante 0\.1 BB per dealt seat \/ 25 BB \/ chip EV \/ exploitability 0\.00132/);
  assert.ok(s.notes.some((x) => /at most 3 players/.test(x)) && s.notes.some((x) => /equity-realization estimate/.test(x)) && s.notes.some((x) => /No claim/.test(x)));
  assert.deepEqual(r.node.line, ['Fold', 'Fold', 'Fold', 'Fold', 'Raise 2', 'Fold', 'Fold']);
  assert.equal(r.node.potBB, 4.3); assert.equal(r.node.toCallBB, 1); assert.equal(r.node.matchesRecordedLine, true);
  assert.deepEqual(r.actions.map((a) => [a.label, a.kind, a.toBB, a.toChips, a.legal]), [['Fold', 'fold', null, null, true], ['Call 1', 'call', 2, 200, true], ['3-bet 7', 'raise', 7, 700, true], ['All-in 24.9', 'all-in', 24.9, 2490, true]]);
  // range level, as notes B 7.2 prints it: Fold 36.79% | Call 1 50.15% | 3-bet 7 0.00% | All-in 24.9 13.06%
  assert.deepEqual(r.aggregate.frequencies.map((a) => pct2(a.frequency)), ['36.79', '50.15', '0.00', '13.06']);
  // hero class 55: call 100%; EVs vs fold 1.704 / 0.948 / 1.460 (notes B 7.2)
  assert.equal(r.heroClass.name, '55'); assert.equal(r.heroClass.index, 126); assert.equal(r.heroClass.reach, 1);
  assert.deepEqual(r.actions.map((a) => a.q63), [0, 63, 0, 0]);
  assert.deepEqual(r.actions.map((a) => a.evBB.toFixed(3)), ['0.000', '1.704', '0.948', '1.460']);
  assert.deepEqual(r.recordedAction, { type: 'call', toBB: 2, inChart: true, chartLabel: 'Call 1', frequency: 1, evBB: r.actions[1].evBB });
  const sc = scratch('scratch-bb-vs-open-8max-25bb-518.json').find((x) => x.opener === 'CO');
  sameAsScratch(r, sc, 'BB vs CO 2.0');
  assert.deepEqual(sc.hands['55'].freq, [0, 1, 0, 0]);
  assert.deepEqual(r.alternatives, []);
  assert.match(r.notMatched['8max-pushfold'][0], /CO raise to 2\.0 BB is not all-in/);
});

test('first integration, CO opens 2.5 BB: refused with every reason; never approximated by lookup()', () => {
  const dp = exampleDp('first-integration-bb-vs-co-open-2.5.jsonl');
  for (const opts of [undefined, { allowApproximation: true }]) {
    const r = CS.lookup(dp, opts);
    assert.equal(r.ok, false); assert.equal(r.code, 'no-exact-precomputed-strategy'); assert.equal(r.kind, 'none'); assert.equal(r.gtoClaim, false);
    assert.deepEqual(r.reasons, ['[8max-518] CO open size 2.5 BB not in chart (chart opens 2.0 BB)', '[8max-pushfold] CO raise to 2.5 BB is not all-in (push/fold model: first in is all-in 24.9 BB or fold)']);
    assert.deepEqual(r.tried, ['8max-518', '8max-pushfold']);
  }
});

test('every BB-versus-open node of the 8-max 25 BB chart equals the independent lookup (7 openers x 169 classes)', () => {
  const ref = scratch('scratch-bb-vs-open-8max-25bb-518.json');
  const cases = [['t8-bb-vs-utg', 'UTG'], ['t8-bb-vs-utg1', 'UTG+1'], ['t8-bb-vs-mp', 'MP'], ['t8-bb-vs-hj', 'HJ'], ['t8-bb-vs-btn', 'BTN'], ['t8-bb-vs-sb', 'SB']];
  for (const [id, opener] of cases) {
    const r = CS.lookup(dpOf(id), { includeRange: true });
    assert.equal(r.ok, true, id + ' ' + JSON.stringify(r.reasons)); assert.equal(r.source.library, '8max-518');
    const rec = ref.find((x) => x.opener === opener);
    assert.deepEqual(r.node.line, rec.line, id + ' line');
    assert.ok(Math.abs(r.node.potBB - rec.pot) < 1e-9 && Math.abs(r.node.toCallBB - rec.toCall) < 1e-9, id + ' pot / price');
    sameAsScratch(r, rec, 'BB vs ' + opener);
  }
  // the recorded all-in of the big blind (t8-bb-vs-btn) is the chart's All-in 24.9
  const j = CS.lookup(dpOf('t8-bb-vs-btn'));
  assert.equal(j.recordedAction.chartLabel, 'All-in 24.9'); assert.equal(j.recordedAction.inChart, true);
});

test('6-max 25 BB: chart 5.18 first, R2 (pf-5.31-fs-v1-r2) as the alternative; both equal the independent lookups', () => {
  const r518 = scratch('scratch-bb-vs-open-6max-25bb-518.json'), r535 = scratch('scratch-bb-vs-open-6max-25bb-535.json');
  for (const [id, opener] of [['t6-bb-vs-utg', 'UTG'], ['t6-bb-vs-hj', 'HJ'], ['t6-bb-vs-co', 'CO'], ['t6-bb-vs-btn', 'BTN'], ['t6-bb-vs-sb', 'SB']]) {
    const dp = dpOf(id), a = CS.lookup(dp, { includeRange: true });
    assert.equal(a.ok, true, id); assert.equal(a.source.library, '6max-518'); assert.deepEqual(a.alternatives.map((x) => x.library), ['6max-535']);
    sameAsScratch(a, r518.find((x) => x.opener === opener), '6-max 5.18 BB vs ' + opener);
    const b = CS.lookup(dp, { includeRange: true, libraries: ['6max-535'] });
    assert.equal(b.ok, true, id + ' R2'); assert.equal(b.source.library, '6max-535'); assert.equal(b.source.experimental, true); assert.equal(b.source.shownFirst, false);
    assert.equal(b.source.modelId, 'pf-5.31-fs-v1-r2'); assert.equal(b.source.exploitability, 0.0005);
    sameAsScratch(b, r535.find((x) => x.opener === opener), '6-max R2 BB vs ' + opener);
  }
  // notes B 7.3, R2 BB vs CO: 31.09 / 57.13 / 0.08 / 11.69
  const co = CS.lookup(dpOf('t6-bb-vs-co'), { libraries: ['6max-535'] });
  assert.deepEqual(co.aggregate.frequencies.map((a) => pct2(a.frequency)), ['31.09', '57.13', '0.08', '11.69']);
});

test('the silent-substitution hazard: EightMax\'s own loader accepts ante none / 0.125 / stack 24 / 26, lookup() refuses each with its reason', () => {
  const s = CS.load({ libraries: ['8max-518'] });
  const probe = (o) => s.hazardProbe('8max-518', 25, o);
  assert.deepEqual([probe({ anteType: 'none' }), probe({ ante: 0.125 }), probe({ stack: 24 }), probe({ stack: 26 })].map((x) => [x.loaded, x.rootPot]), [[true, 1.5], [true, 2.5], [true, 2.3], [true, 2.3]]);
  assert.deepEqual([probe({ anteType: 'bba', ante: 1 }), probe({ stack: 20 }), probe({ n: 6 })].map((x) => x.loaded), [false, false, false]);
  const expect = {
    't8-ante-none': '[8max-518] ante type none not in chart (chart: classic ante 0.1 BB per dealt seat)',
    't8-ante-0.125': '[8max-518] ante 0.125 BB not in chart (chart: classic ante 0.1 BB per dealt seat)',
    't8-stack-24': '[8max-518] stack 24.0 BB not a chart depth (chart depths: 15, 20, 25, 30, 40, 50, 60, 80, 100 BB)',
    't8-stack-26': '[8max-518] stack 26.0 BB not a chart depth (chart depths: 15, 20, 25, 30, 40, 50, 60, 80, 100 BB)',
    't8-bb-ante': '[8max-518] ante type big-blind not in chart (chart: classic ante 0.1 BB per dealt seat)',
    't8-unequal': '[8max-518] stacks not equal (25.0, 25.0, 25.0, 25.0, 25.0, 25.0, 25.0, 24.6 BB): the charts need equal stacks',
  };
  for (const [id, reason] of Object.entries(expect)) {
    const r = CS.lookup(dpOf(id));
    assert.equal(r.ok, false, id); assert.equal(r.code, 'no-exact-precomputed-strategy');
    assert.ok(r.reasons.includes(reason), id + ': ' + JSON.stringify(r.reasons));
    assert.ok(r.byLibrary['8max-pushfold'].length >= 1, id + ' push/fold reasons');
  }
  // the 0.125 hand is a 200-chip big blind: the conversion uses the hand's own big blind
  assert.equal(dpOf('t8-ante-0.125').format.bb, 200);
});

test('off-chart lines and model limits are refused with the reason (limps, a 3-bet pot entered cold, postflop, overcalls, straddle, ICM payoff)', () => {
  const reasons = (id, o) => { const r = CS.lookup(dpOf(id), o); assert.equal(r.ok, false, id); return r.reasons; };
  assert.ok(reasons('t8-limp-4way').includes('[8max-518] UTG open-limp not in the chart model (only the small blind may limp; chart options here: Fold, Raise 2, All-in 24.9)'));
  assert.ok(reasons('t8-co-btn3bet-sb').includes('[8max-518] the chart model folds SB here without a decision (players who have not entered the pot fold to 3-bets; at most 3 players per pot)'));
  assert.ok(reasons('t8-postflop').includes('[8max-518] street flop: the precomputed charts cover preflop decisions only'));
  assert.ok(reasons('t8-10bb-overcall').some((x) => /^\[8max-pushfold\] after BTN calls the all-in the push\/fold model ends the action \(no overcalls\)/.test(x)));
  assert.ok(reasons('c8-straddle').includes('[cash-528] straddle 2.0 BB not in chart (no straddled chart is shipped)'));
  assert.ok(reasons('t8-icm-context', { payoff: 'icm' }).includes('[8max-518] payoff ICM requested: the charts value chips (chip EV); no ICM chart exists'));
  const chip = CS.lookup(dpOf('t8-icm-context'));
  assert.equal(chip.ok, true); assert.ok(chip.warnings.some((w) => /ICM context/.test(w)), 'a chip-EV answer for an ICM hand says so');
});

test('lines past the first decision: SB limp, iso-raise, opener facing a 3-bet, and a class the chart never brings there', () => {
  const limp = CS.lookup(dpOf('t8-sb-limp-bb-check'));
  assert.equal(limp.ok, true);
  assert.deepEqual(limp.actions.map((a) => [a.label, a.kind]), [['Check', 'check'], ['Raise 3', 'raise'], ['All-in 24.9', 'all-in']]);
  assert.equal(limp.node.level, 0); assert.equal(limp.node.potBB, 2.8); assert.equal(limp.node.toCallBB, 0);
  // notes B 2.4: the BB facing an SB limp, 8-max 25 BB: Check 63.1% | Raise 3 22.4% | All-in 24.9 14.6%
  assert.deepEqual(limp.aggregate.frequencies.map((a) => (a.frequency * 100).toFixed(1)), ['63.1', '22.4', '14.6']);
  const iso = CS.lookup(dpOf('t8-sb-limp-bb-raise3-sb'));
  assert.equal(iso.ok, true); assert.deepEqual(iso.node.line, ['Fold', 'Fold', 'Fold', 'Fold', 'Fold', 'Fold', 'Limp', 'Raise 3']);
  assert.equal(iso.node.actor.position, 'SB'); assert.equal(iso.recordedAction.chartLabel, 'Call 2');
  const tb = CS.lookup(dpOf('t8-co-btn3bet-co'));
  assert.equal(tb.ok, true); assert.deepEqual(tb.node.line.slice(4, 6), ['Raise 2', '3-bet 5.5']); assert.equal(tb.heroClass.name, 'QQ');
  assert.ok(tb.heroClass.reach > 0); assert.deepEqual(tb.warnings, []);
  assert.deepEqual(tb.node.path.filter((p) => p.auto).map((p) => p.position), ['SB', 'BB'], 'the blinds fold to the 3-bet in the model (no node)');
  // 0.37.0 Milestone 6.4 review fix: a class with reach 0 has no stored strategy (the codec default is fold): refused, never shown as the chart's answer
  const r0 = CS.lookup(dpOf('t8-co-btn3bet-co-reach0'));
  assert.equal(r0.ok, false); assert.equal(r0.code, 'no-exact-precomputed-strategy'); assert.equal(r0.actions, undefined);
  assert.ok(r0.reasons.some((x) => /^\[8max-518\] hero's class 75o never reaches this node in the chart \(reach 0\): the chart holds no strategy for it here/.test(x)), JSON.stringify(r0.reasons));
  const a0 = CS.approximate(dpOf('t8-co-btn3bet-co-reach0'), { allowApproximation: true });
  assert.equal(a0.ok, false, 'not approximated from a stored default either'); assert.ok(a0.reasons.some((x) => /reach 0/.test(x)));
});

test('push/fold charts: 10 BB jam or fold and call or fold; at 25 BB the push/fold alternative equals the independent output', () => {
  const ten = CS.lookup(dpOf('t8-10bb-co-jam-bb'));
  assert.equal(ten.ok, true); assert.equal(ten.source.library, '8max-pushfold'); assert.equal(ten.source.libraryGlobal, 'EM.CHARTS');
  assert.deepEqual(ten.actions.map((a) => [a.label, a.kind, a.toBB, a.toChips, a.legal]), [['Fold', 'fold', null, null, true], ['Call all-in', 'call', 9.9, 990, true]]);
  assert.deepEqual(ten.node.line, ['Fold', 'Fold', 'Fold', 'Fold', 'All-in 9.9', 'Fold', 'Fold']); assert.equal(ten.node.potBB, 2.3 + 9.9);
  assert.ok(ten.source.exploitability < 5e-6); assert.ok(ten.source.notes.some((x) => /first caller ends the action/.test(x)));
  const first = CS.lookup(dpOf('t8-10bb-utg-first'));
  assert.equal(first.ok, true); assert.deepEqual(first.actions.map((a) => [a.label, a.toChips, a.legal]), [['Fold', null, true], ['All-in 9.9', 990, true]]);
  assert.ok(first.warnings.some((w) => /allows more than the model/.test(w)));
  // 25 BB, CO jams: the 5.18 chart answers first, the push/fold chart is the exact alternative
  const j = CS.lookup(dpOf('t8-co-jam-bb'));
  assert.equal(j.ok, true); assert.equal(j.source.library, '8max-518'); assert.deepEqual(j.actions.map((a) => a.label), ['Fold', 'Call all-in']);
  const alt = j.alternatives.find((a) => a.library === '8max-pushfold'); assert.ok(alt);
  const out = rd(path.join(FIX, 'scratch-bb-vs-open-8max-25bb-518.stdout.txt'));
  const m = out.match(/CO jams ([\d.]+)% of hands; BB calls the CO jam with ([\d.]+)%.* 55:([\d.]+)/);
  assert.ok(m, 'the independent push/fold line for CO');
  assert.equal(pct2(alt.aggregate.frequencies[1].frequency), m[2], 'BB calls the CO jam with 9.80%');
  assert.equal(alt.actions[1].frequency.toFixed(2), m[3], '55 calls 0.67');
  assert.equal(m[2], '9.80');
});

test('cash charts match only the configuration they assume: 5% rake capped at 3 BB, no flop no drop, no ante, no straddle, 100-250 BB', () => {
  const c8 = CS.lookup(dpOf('c8-btn-bb-rake'));
  assert.equal(c8.ok, true, JSON.stringify(c8.reasons)); assert.equal(c8.source.library, 'cash-528'); assert.deepEqual(c8.alternatives.map((a) => a.library), ['cash-520']);
  assert.deepEqual(c8.actions.map((a) => a.label), ['Fold', 'Call 1.5', '3-bet 10']);
  assert.deepEqual(c8.source.config.rake, { rate: 0.05, cap: 3 }); assert.equal(c8.source.config.anteType, 'none'); assert.equal(c8.source.depth, 100);
  assert.ok(c8.source.notes.some((x) => /growth factor/.test(x)));
  const c6 = CS.lookup(dpOf('c6-co-bb-rake'));
  assert.equal(c6.ok, true); assert.equal(c6.source.seats, 6); assert.equal(c6.source.chartId, 'cash-528@6max-100');
  assert.ok(CS.lookup(dpOf('c8-no-rake')).reasons.includes('[cash-528] no rake: not in chart (chart: rake 5% capped at 3 BB, no flop no drop)'));
  assert.ok(CS.lookup(dpOf('c8-rake-4pct')).reasons.includes('[cash-520] rake 4% not in chart (chart: 5%)'));
});

// 0.37.0 Milestone 6.4 review fix: the ledger rakes with rake.capsByPlayers[players dealt in]; a cap that differs from the chart's is refused
test('cash charts: a rake cap by number of players (capsByPlayers) that differs from the chart cap is refused; one for another player count is not', () => {
  const i = SCEN.findIndex((s) => s.id === 'c8-btn-bb-rake'), base = RECS[i], k = base.source.scenario.heroActionIndex;
  const withCaps = (caps) => { const r = JSON.parse(JSON.stringify(base)); r.game.rake.capsByPlayers = caps; assert.equal(RH.validate(r).ok, true); const dp = HR.decisionPoint(r, k); assert.equal(dp.ok, true); return dp; };
  assert.equal(base.game.dealtIn, 8); assert.equal(base.game.rake.cap, 3 * base.game.bb);
  const one = withCaps({ 8: base.game.bb });
  assert.deepEqual(one.format.rake.capsByPlayers, { 8: base.game.bb }, 'the decision point keeps capsByPlayers');
  const r1 = CS.lookup(one); assert.equal(r1.ok, false);
  assert.ok(r1.reasons.includes('[cash-528] rake cap 1.0 BB for 8 players dealt in (rake.capsByPlayers) not in chart (chart: 3.0 BB)'), JSON.stringify(r1.reasons));
  assert.ok(r1.reasons.includes('[cash-528] rake caps by number of players not in chart (chart: one cap of 3.0 BB; this hand: 8 dealt in, cap 1.0 BB)'));
  const r0 = CS.lookup(withCaps({ 8: 0 })); assert.equal(r0.ok, false);
  assert.ok(r0.reasons.includes('[cash-528] rake without a cap for 8 players dealt in (rake.capsByPlayers) not in chart (chart: capped at 3 BB)'), JSON.stringify(r0.reasons));
  // a cap for six players does not apply to this eight-player hand: the chart still matches exactly
  const other = CS.lookup(withCaps({ 6: base.game.bb })); assert.equal(other.ok, true, JSON.stringify(other.reasons)); assert.equal(other.source.chartId, 'cash-528@8max-100');
});

test('six players dealt at an eight-seat table are answered by the 6-max charts', () => {
  const r = CS.lookup(dpOf('t8-six-dealt'));
  assert.equal(r.ok, true); assert.equal(r.source.library, '6max-518'); assert.equal(r.source.seats, 6); assert.equal(r.node.potBB, 4.1);
  assert.deepEqual(r.alternatives.map((a) => a.library), ['6max-535']);
});

test('approximate(): only with allowApproximation:true, labelled approximation with the full mapping', () => {
  const dp = exampleDp('first-integration-bb-vs-co-open-2.5.jsonl');
  for (const o of [undefined, {}, { allowApproximation: 'yes' }]) { const r = CS.approximate(dp, o); assert.equal(r.ok, false); assert.equal(r.code, 'approximation-not-allowed'); }
  const a = CS.approximate(dp, { allowApproximation: true });
  assert.equal(a.ok, true); assert.equal(a.kind, 'approximation'); assert.equal(a.exact, false); assert.equal(a.source.kind, 'approximation'); assert.equal(a.gtoClaim, false);
  assert.equal(a.node.matchesRecordedLine, false); assert.match(a.warnings[0], /^APPROXIMATION/);
  assert.deepEqual(a.approximation.mapping, [{ what: 'action', i: 4, position: 'CO', from: 'raise to 2.5 BB', to: 'Raise 2 (2.0 BB)' }]);
  assert.equal(a.recordedAction.inChart, false);
  const st = CS.approximate(dpOf('t8-stack-24'), { allowApproximation: true });
  assert.equal(st.ok, true); assert.equal(st.approximation.depth, 25); assert.match(st.approximation.mapping[0].from, /24\.0 BB/);
  for (const id of ['t8-limp-4way', 't8-postflop', 'c8-straddle']) assert.equal(CS.approximate(dpOf(id), { allowApproximation: true }).code, 'no-approximation', id);
});

test('every exact result: frequencies sum to 1, chart actions are legal, no GTO claim; results are deterministic across fresh loads', () => {
  const fresh = CS.load();
  let ok = 0, refused = 0;
  const all = SCEN.map((s) => s.id).map((id) => [id, dpOf(id)]).concat([['example-2.0', exampleDp('first-integration-bb-vs-co-open-2.0.jsonl')], ['example-2.5', exampleDp('first-integration-bb-vs-co-open-2.5.jsonl')]]);
  for (const [id, dp] of all) {
    const r = CS.lookup(dp), r2 = fresh.lookup(dp);
    assert.equal(noMs(r), noMs(r2), id + ' deterministic');
    assert.equal(r.gtoClaim, false); assert.equal(r.accuracyVerified, false);
    if (!r.ok) { refused++; assert.equal(r.code, 'no-exact-precomputed-strategy', id); assert.ok(r.reasons.length >= 1); continue; }
    ok++;
    assert.equal(r.kind, 'precomputed-strategy'); assert.equal(r.exact, true); assert.equal(r.node.matchesRecordedLine, true); assert.equal(r.mapping, undefined);
    assert.equal(r.actions.reduce((x, a) => x + a.q63, 0), 63, id + ' class frequencies');
    assert.ok(Math.abs(r.actions.reduce((x, a) => x + a.frequency, 0) - 1) < 1e-9, id);
    assert.ok(Math.abs(r.aggregate.frequencies.reduce((x, a) => x + a.frequency, 0) - 1) < 1e-6, id + ' range frequencies');
    for (const a of r.actions) { assert.ok(a.evBB === null || Number.isFinite(a.evBB), id + ' ev'); assert.equal(a.legal, true, id + ' ' + a.label + ' legal'); }
    assert.equal(r.checks.length, 7);
  }
  // the reach-0 scenario (t8-co-btn3bet-co-reach0) is refused since the review fix: 22 exact, 15 refused
  assert.deepEqual([ok, refused], [22, 15], '35 scenarios + the two first-integration examples');
});

test('chart trees are kept least-recently-used, at most MAX_TREES (a long-running service does not keep every depth it ever built)', () => {
  const src = CS.load(), L = CS.LIBRARIES['8max-518'];
  assert.equal(src.ok, true); assert.equal(CS.MAX_TREES, 4);
  for (const S of L.depths) src._tree(L, 8, S, false);
  assert.deepEqual(src._treeKeys(), L.depths.slice(-CS.MAX_TREES).map((S) => '8max-518|8|' + S), 'the last built trees are kept');
  src._tree(L, 8, L.depths[L.depths.length - CS.MAX_TREES], false);   // used again: now the most recent
  src._tree(L, 8, L.depths[0], true);                                  // rebuilt (with data) after its eviction
  const keys = src._treeKeys(); assert.equal(keys.length, CS.MAX_TREES); assert.equal(keys[keys.length - 1], '8max-518|8|' + L.depths[0]);
  assert.ok(keys.includes('8max-518|8|' + L.depths[L.depths.length - CS.MAX_TREES]), 'the re-used tree was not evicted');
  // lookups still answer after evictions (the 25 BB first-integration chart)
  assert.equal(src.lookup(exampleDp('first-integration-bb-vs-co-open-2.0.jsonl')).ok, true);
});

test('a malformed or failed decision point is refused, never thrown', () => {
  for (const bad of [null, undefined, {}, { kind: 'x' }, 42]) { const r = CS.lookup(bad); assert.equal(r.ok, false); assert.equal(r.code, 'invalid-decision-point'); }
  const dp = Object.assign({}, exampleDp('first-integration-bb-vs-co-open-2.0.jsonl'), { ok: false, problems: [{ code: 'cross-check-pot' }] });
  const r = CS.lookup(dp); assert.equal(r.code, 'invalid-decision-point'); assert.match(r.reasons[0], /cross-check-pot/);
});

test('coverage (tools/chart-check-0370m64.cjs) agrees with notes B, and the fixture hands are what their scenarios produce', () => {
  const c = TOOL.coverage({ libraries: '8max-518,8max-pushfold,6max-518,cash-528' });
  assert.equal(c.code, 0);
  const row = (lib, n, d) => c.json.rows.find((r) => r.library === lib && r.n === n && r.depth === d);
  const r25 = row('8max-518', 8, 25);
  assert.deepEqual([r25.nodes, r25.decisions, r25.terminals], [1733, 769, { foldOut: 272, flopHU: 171, flop3: 77, flop4: 0, allIn: 444 }]);
  assert.equal(r25.decisionsByPosition.BB, 1 + 56 + 2 + 49); assert.equal(r25.rootPot, 2.3); assert.equal(r25.dataFits, true);
  assert.equal(r25.bbVsOpen.length, 7);
  assert.deepEqual([row('6max-518', 6, 25).nodes, row('6max-518', 6, 25).decisions], [708, 306]);
  assert.equal(c.json.rows.filter((r) => r.library === '8max-518').length, 9);
  assert.equal(c.json.rows.filter((r) => r.library === '8max-pushfold').length, 23);
  assert.equal(c.json.rows.filter((r) => r.library === 'cash-528').length, 8);
  assert.ok(c.json.rows.every((r) => r.type === 'pushfold' || r.dataFits), 'every chart string fits its tree');
  assert.match(c.text, /## Answered exactly/);
  const h = TOOL.hazards(); assert.equal(h.code, 0); assert.equal(h.json.filter((x) => x.loaded).length, 4);
  // provenance: the independent outputs are the recorded ones; hands.jsonl is what scenarios.json produces
  const prov = JSON.parse(rd(path.join(FIX, 'PROVENANCE.json')));
  for (const f of Object.keys(prov.files).filter((x) => x.startsWith('scratch-'))) assert.equal(sha(path.join(FIX, f)), prov.files[f].sha256, f);
  assert.equal(sha(path.join(FIX, 'scratch-bb-vs-open-8max-25bb-518.json')), 'ca3d45c20e73d33cdd0089f65faa563b36d0b976638751a031a318455c560dfd');
  const fx = TOOL.fixtures({});
  assert.deepEqual(fx.json, { scenarios: SCEN.length, same: true, replayFailures: 0 });
  assert.equal(RECS.length, SCEN.length);
});
