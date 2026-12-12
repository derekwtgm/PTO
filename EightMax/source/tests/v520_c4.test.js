// EightMax 5.20 (Phase 10, cash games): tools/c4_520.js, the tool of plan rule C4 (how the ranges of the cash charts change).
//
//   Tested here:
//     - the rule on synthetic statistics: a difference is a CHANGE only if it is at least 2 points and larger than the
//       largest move between a chart and its twice-iterations solve; rows zero by construction are not compared and do
//       not count in that move; with one straddled chart the straddler's rows and the big blind's first-in are apart;
//     - stats and compare on small charts of tools/gen_deep520.js (3 seats): the C4 rows, the refusals (a twice chart
//       that is not twice the iterations, a chart not solved with the stop rule, a packed exploitability above 0.002 bb);
//       the values of the opener facing a 3-bet, the 3-bettor facing a 4-bet (with the plan's 5-bet row, the sum of its
//       two detail rows) and the iso-raiser facing a re-raise against an independent reach computation, which differs
//       from the computation without the reach weighting and from the one with any raiser to level 1 as the opener;
//     - the comparisons of plan C4 and the chart names (c4-<n>-<S>-<ante>-<rake>[-straddle][-x2].json), report on a
//       directory without charts.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process');
const src = path.resolve(__dirname, '..');
const C4 = require('../tools/c4_520.js');
const TOOL = path.join(src, 'tools/c4_520.js'), GEN = path.join(src, 'tools/gen_deep520.js');
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em520c4-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };

// a synthetic chart's statistics: rows {id: value} (a value of 'bc' is zero by construction; extra.detail: ids of detail rows)
function synth(values, extra = {}) {
  const rows = Object.entries(values).map(([id, v]) => {
    const [gr, position] = id.split(' '), [group, row] = gr.split('.');
    return { id, group, row, position: position || null, value: v === 'bc' ? 0 : v, status: v === 'bc' ? 'by construction' : 'value', reason: v === 'bc' ? 'synthetic' : null,
      detail: (extra.detail || []).includes(id), straddler: !!(extra.straddler && position === extra.straddler), bbFirstIn: group === 'firstIn' && position === 'BB', bbOpener: group === 'openerFacing3Bet' && position === 'BB' };
  });
  return { n: 6, straddle: !!extra.straddler, rows, warnings: [] };
}
// The opener, 3-bettor and iso-raiser spots of a chart computed independently of tools/c4_520.js and tools/pf519.js visit
// (and of the nodes' lvl, vol and line): along every path from the root each seat's reach of a hand class is the product
// of its action probabilities; a node weighs the product over the seats of their pi-weighted reach (card removal ignored);
// the seat to act's frequency of an action is the share of its pi- and reach-weighted hands. The spot is read from the
// actions taken on the path: the opener made the first raise with no call before it, the iso-raiser the first raise after
// a call (a limp); the 3-bettor is the second raiser of a line without a limp. Points by row id.
// opt.weighting 'node': every node weighs 1 and the hands only pi (the reach weighting dropped); opt.opener 'any': any
// raiser to level 1 is the opener (limp lines in the opener and 3-bettor spots).
function independentSpots(j, opt = {}) {
  const E = globalThis.EM, m = E.DeepTree(j.cfg); m.load(j.pack);
  const pi = E.initPushFoldTables().pi, NC = 169, K = E.DEEP_KIND, acc = {};
  const add = (spot, x, w, fr) => { for (const [r, v] of Object.entries(fr)) { const k = spot + '.' + r + ' ' + m.positions[x], o = acc[k] || (acc[k] = [0, 0]); o[0] += w * v; o[1] += w; } };
  (function walk(id, reach, hist) {
    const nd = m.nodes[id];
    if (nd.type === 3) return walk(nd.child, reach, hist);
    if (nd.type !== 0) return;
    const x = nd.x, marg = reach.map(r => { let s = 0; for (let h = 0; h < NC; h++) s += pi[h] * r[h]; return s; });
    const w = marg.reduce((a, b) => a * b, 1);
    if (!(w > 0)) return;
    const hw = opt.weighting === 'node' ? Array.from(pi) : Array.from(pi, (v, h) => v * reach[x][h] / marg[x]);
    const p = nd.acts.map((a, i) => { let s = 0; for (let h = 0; h < NC; h++) s += hw[h] * nd.avg[i * NC + h]; return s; });
    const sum = (f) => nd.acts.reduce((s, a, i) => s + (f(a.kind) ? p[i] : 0), 0) * 100;
    const raises = hist.filter(e => e.k >= K.RAISE).map(e => e.x), first = hist.findIndex(e => e.k >= K.RAISE);
    const limp = opt.opener !== 'any' && hist.slice(0, first < 0 ? hist.length : first).some(e => e.k === K.CALL), ww = opt.weighting === 'node' ? 1 : w;
    if (raises.length === 2 && raises[0] === x) add(limp ? 'isoRaiserFacingReRaise' : 'openerFacing3Bet', x, ww, limp ? { call: sum(k => k === K.CALL), reRaise: sum(k => k >= K.RAISE) } : { call: sum(k => k === K.CALL), fourBet: sum(k => k >= K.RAISE) });
    if (raises.length === 3 && raises[1] === x && !limp) add('threeBettorFacing4Bet', x, ww, { call: sum(k => k === K.CALL), fiveBet: sum(k => k >= K.RAISE), fiveBetBelowAllIn: sum(k => k === K.RAISE), fiveBetAllIn: sum(k => k === K.JAM) });
    nd.acts.forEach((a, i) => { const r2 = reach.slice(); r2[x] = Float64Array.from(reach[x], (v, h) => v * nd.avg[i * NC + h]); walk(a.child, r2, hist.concat([{ x, k: a.kind }])); });
  })(0, Array.from({ length: m.n }, () => new Float64Array(NC).fill(1)), []);
  const out = {}; for (const [k, [a, b]] of Object.entries(acc)) if (b > 0) out[k] = a / b;
  return out;
}
const SPOTS = ['openerFacing3Bet', 'threeBettorFacing4Bet', 'isoRaiserFacingReRaise'];
const kindOf = (rows, id) => rows.find(r => r.id === id);

test('5.20 C4 rule on synthetic statistics: 3 points with a 1-point move is a CHANGE, with a 4-point move it is not; 1.9 points is not; by-construction rows excluded', () => {
  const A = { 'firstIn.raise CO': 30, 'facingAnOpen.call BB': 10, 'facingAnOpen.threeBet BB': 12, 'firstIn.limp CO': 'bc', 'flops.fourWay': 'bc', 'flops.threeWay': 5 };
  const B = { 'firstIn.raise CO': 27, 'facingAnOpen.call BB': 8.1, 'facingAnOpen.threeBet BB': 10, 'firstIn.limp CO': 'bc', 'flops.fourWay': 'bc', 'flops.threeWay': 5.5 };
  const a = synth(A), b = synth(B);
  // the twice-iterations solve of A: the largest move is 1 point (a by-construction row moving more does not count)
  const t1 = synth({ ...A, 'flops.threeWay': 6, 'firstIn.limp CO': 'bc' }), m1 = C4.largestMove(a, t1);
  assert.equal(m1.move, 1); assert.equal(m1.id, 'flops.threeWay');
  const bcMove = synth({ ...A, 'flops.threeWay': 6 }); bcMove.rows.find(r => r.id === 'firstIn.limp CO').value = 50;
  assert.equal(C4.largestMove(a, bcMove).move, 1);
  let rows = C4.compareStats(a, b, m1.move);
  assert.equal(kindOf(rows, 'firstIn.raise CO').kind, 'compared');
  assert.equal(kindOf(rows, 'firstIn.raise CO').diff, 3);
  assert.equal(kindOf(rows, 'firstIn.raise CO').change, true);                 // 3 points, move 1: a change
  assert.ok(Math.abs(kindOf(rows, 'facingAnOpen.call BB').diff - 1.9) < 1e-12);
  assert.equal(kindOf(rows, 'facingAnOpen.call BB').change, false);            // 1.9 points: never a change
  assert.equal(kindOf(rows, 'facingAnOpen.threeBet BB').change, true);         // exactly 2 points, move 1: a change
  for (const id of ['firstIn.limp CO', 'flops.fourWay']) { assert.equal(kindOf(rows, id).kind, 'by construction'); assert.equal(kindOf(rows, id).change, undefined); }
  // a 4-point move: 3 points is no change; neither is a difference equal to the move
  const t4 = synth({ ...A, 'firstIn.raise CO': 26 }), m4 = C4.largestMove(a, t4);
  assert.equal(m4.move, 4);
  rows = C4.compareStats(a, b, m4.move);
  assert.equal(kindOf(rows, 'firstIn.raise CO').change, false);
  assert.equal(C4.compareStats(a, b, 3).find(r => r.id === 'firstIn.raise CO').change, false);
  assert.equal(C4.isChange(3, 1), true); assert.equal(C4.isChange(-3, 1), true); assert.equal(C4.isChange(3, 4), false); assert.equal(C4.isChange(1.9, 0), false);
  assert.equal(C4.isChange(2, 0), true); assert.equal(C4.isChange(2.5, 2.5), false);
  // a row zero by construction in one chart only is not compared either
  const b2 = synth({ ...B, 'facingAnOpen.call BB': 'bc' });
  assert.equal(kindOf(C4.compareStats(a, b2, 0), 'facingAnOpen.call BB').kind, 'by construction');
  // detail rows (the 5-bet's split, the iso-raiser) are listed with their difference, never a change, and not in the noise
  const det = ['threeBettorFacing4Bet.fiveBetAllIn BB', 'isoRaiserFacingReRaise.call BB'];
  const ad = synth({ ...A, 'threeBettorFacing4Bet.fiveBet BB': 10, 'threeBettorFacing4Bet.fiveBetAllIn BB': 9, 'isoRaiserFacingReRaise.call BB': 40 }, { detail: det });
  const bd = synth({ ...B, 'threeBettorFacing4Bet.fiveBet BB': 6, 'threeBettorFacing4Bet.fiveBetAllIn BB': 2, 'isoRaiserFacingReRaise.call BB': 20 }, { detail: det });
  const td = synth({ ...A, 'flops.threeWay': 6, 'threeBettorFacing4Bet.fiveBet BB': 10.5, 'threeBettorFacing4Bet.fiveBetAllIn BB': 1, 'isoRaiserFacingReRaise.call BB': 10 }, { detail: det });
  const md = C4.largestMove(ad, td); assert.equal(md.move, 1); assert.equal(md.id, 'flops.threeWay');
  rows = C4.compareStats(ad, bd, md.move);
  for (const id of det) { assert.equal(kindOf(rows, id).kind, 'detail', id); assert.equal(kindOf(rows, id).change, undefined, id); }
  assert.equal(kindOf(rows, 'isoRaiserFacingReRaise.call BB').diff, 20);
  assert.equal(kindOf(rows, 'threeBettorFacing4Bet.fiveBet BB').kind, 'compared'); assert.equal(kindOf(rows, 'threeBettorFacing4Bet.fiveBet BB').change, true);
});

test('5.20 C4 rule: with one straddled chart the straddler\'s rows and the big blind\'s first-in are listed apart', () => {
  const v = { 'firstIn.raise MP': 15, 'facingAnOpen.call MP': 5, 'firstIn.raise BB': 50, 'firstIn.raise CO': 25, 'openerFacing3Bet.call BB': 30, 'openerFacing3Bet.call CO': 30 };
  const s = synth({ ...v, 'firstIn.raise MP': 'bc', 'facingAnOpen.call MP': 30 }, { straddler: 'MP' }), u = synth(v);
  const rows = C4.compareStats(s, u, 0);
  for (const id of ['firstIn.raise MP', 'facingAnOpen.call MP', 'firstIn.raise BB', 'openerFacing3Bet.call BB']) assert.equal(kindOf(rows, id).kind, 'apart', id);
  assert.match(kindOf(rows, 'openerFacing3Bet.call BB').reason, /the big blind as opener/);
  assert.equal(kindOf(rows, 'firstIn.raise CO').kind, 'compared'); assert.equal(kindOf(rows, 'openerFacing3Bet.call CO').kind, 'compared');
  // both straddled: compared as any other rows
  assert.equal(kindOf(C4.compareStats(s, s, 0), 'facingAnOpen.call MP').kind, 'compared');
});

test('5.20 C4 stats and compare on small charts (3 seats): rows, the rule, the refusals', { timeout: 600000 }, (t) => {
  const d = tmp(t), f = (x) => path.join(d, x);
  const gen = (out, ...a) => { const r = cp.spawnSync(process.execPath, [GEN, 'chart', '--out', f(out), '--seats', '3', '--depth', '100', ...a], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return JSON.parse(fs.readFileSync(f(out), 'utf8')); };
  const a = gen('a.json'), b = gen('b.json', '--ante', 'classic:0.1'), s = gen('s.json', '--straddle', '--rate', '0.05', '--cap', '3');
  gen('a2.json', '--iterations', String(2 * a.iterations)); gen('a3.json', '--iterations', String(2 * a.iterations + 25)); gen('fixed.json', '--ante', 'classic:0.1', '--iterations', '100');
  const st = C4.stats(f('a.json'));
  assert.equal(st.loadsTo, a.exploitabilityPacked);
  assert.deepEqual(st.positions, ['BTN', 'SB', 'BB']);
  const row = (S, id) => S.rows.find(r => r.id === id);
  assert.equal(row(st, 'firstIn.limp BTN').status, 'by construction');
  assert.equal(row(st, 'firstIn.allIn BTN').reason, 'first-in all-in at 30 bb effective or more');
  assert.equal(row(st, 'firstIn.limp SB').status, 'value');
  assert.equal(row(st, 'firstIn.raise BB').status, 'never faced');
  assert.equal(row(st, 'flops.fourWay').reason, 'four-way shares (maxIn 3)');
  for (const r of st.rows) if (r.status === 'value') assert.ok(r.value >= 0 && r.value <= 100 + 1e-9, r.id);
  // the first-in, facing-an-open and flop rows are tools/pf519.js chartStats's numbers
  const m = globalThis.EM.DeepTree(a.cfg); m.load(a.pack); const cs0 = require('../tools/pf519.js').chartStats(m);
  m.positions.forEach((p, x) => { for (const [g, k, v] of [['firstIn', 'raise', cs0.firstIn.raise], ['firstIn', 'limp', cs0.firstIn.limp], ['facingAnOpen', 'call', cs0.facingAnOpen.call], ['facingAnOpen', 'threeBet', cs0.facingAnOpen.threeBet]]) assert.equal(row(st, g + '.' + k + ' ' + p).value, v[x]); });
  assert.equal(row(st, 'flops.threeWay').value, cs0.flops.threeWay); assert.equal(row(st, 'flops.withoutAllIn').value, cs0.flops.withoutAllIn * 100);
  const ss = C4.stats(f('s.json'));
  assert.equal(row(ss, 'firstIn.raise BTN').reason, "the straddler's first-in (straddled chart)");
  assert.equal(row(ss, 'firstIn.limp SB').reason, 'every limp in a straddled chart');
  assert.equal(row(ss, 'firstIn.raise BB').status, 'value');
  // the opener, 3-bettor and iso-raiser rows against the independent reach computation, in the plain and the straddled chart
  for (const [S, J] of [[st, a], [ss, s]]) {
    const ind = independentSpots(J), rs = S.rows.filter(r => SPOTS.includes(r.group));
    assert.equal(rs.length, 3 * (2 + 4 + 2));
    for (const r of rs) {
      if (r.id in ind) { assert.notEqual(r.status, 'never faced', r.id); assert.ok(Math.abs(r.value - ind[r.id]) < 1e-7, r.id + ': ' + r.value + ' against ' + ind[r.id]); }
      else assert.equal(r.status, 'never faced', r.id);
      assert.equal(r.detail, r.group === 'isoRaiserFacingReRaise' || /^fiveBet(BelowAllIn|AllIn)$/.test(r.row), r.id);
    }
    // the plan's 5-bet row is every raise at level 3: the sum of its two detail rows
    for (const p of S.positions) { const g = (k) => row(S, 'threeBettorFacing4Bet.' + k + ' ' + p).value; if (g('fiveBet') != null) assert.ok(Math.abs(g('fiveBet') - g('fiveBetBelowAllIn') - g('fiveBetAllIn')) < 1e-9, p); }
    // the test can tell: without the reach weighting the numbers are others
    assert.ok(rs.some(r => r.status === 'value' && Math.abs(r.value - independentSpots(J, { weighting: 'node' })[r.id]) > 1), 'reach weighting');
  }
  // the plain chart: the big blind is never an opener (its raise over the small blind's limp is an iso-raise, its own rows);
  // with any raiser to level 1 as the opener it would be, and the small blind's 3-bettor rows would take the limp-reraise lines
  const any = independentSpots(a, { opener: 'any' });
  assert.equal(row(st, 'openerFacing3Bet.call BB').status, 'never faced'); assert.ok(any['openerFacing3Bet.call BB'] > 1);
  assert.equal(row(st, 'isoRaiserFacingReRaise.call BB').status, 'value'); assert.ok(Math.abs(row(st, 'isoRaiserFacingReRaise.call BB').value - any['openerFacing3Bet.call BB']) < 1e-7);
  assert.ok(Math.abs(row(st, 'threeBettorFacing4Bet.call SB').value - any['threeBettorFacing4Bet.call SB']) > 0.05);
  for (const p of ['BTN', 'SB']) assert.ok(Math.abs(row(st, 'openerFacing3Bet.call ' + p).value - any['openerFacing3Bet.call ' + p]) < 1e-7, p);
  // the straddled chart: the big blind opens first in (rows it has, listed apart against an unstraddled chart)
  assert.equal(row(ss, 'openerFacing3Bet.call BB').status, 'value'); assert.equal(row(ss, 'openerFacing3Bet.call BB').bbOpener, true);
  // compare through the command line, JSON and text
  const run = (...x) => cp.spawnSync(process.execPath, [TOOL, ...x], { encoding: 'utf8' });
  let r = run('compare', f('a.json'), f('b.json'), f('a2.json'), '--label', 'test', '--out', f('c.json'));
  assert.equal(r.status, 0, r.stderr);
  const c = JSON.parse(fs.readFileSync(f('c.json'), 'utf8'));
  assert.equal(c.compared, true); assert.equal(c.twice.of, 'A');
  assert.equal(c.threshold, Math.max(2, c.noise.largestMove));
  for (const x of c.rows.filter(q => q.kind === 'compared')) assert.equal(x.change, Math.abs(x.diff) >= 2 && Math.abs(x.diff) > c.noise.largestMove, x.id);
  assert.deepEqual(c.changes, c.rows.filter(q => q.change).map(q => q.id));
  assert.match(r.stdout, /a difference A - B is a CHANGE only if it is at least 2 points/);
  r = run('compare', f('a.json'), f('b.json'), f('a2.json'), '--json'); assert.equal(r.status, 0); assert.equal(JSON.parse(r.stdout).compared, true);
  // the twice chart may be B's; --twice-of another chart (b and s, with the noise of a)
  r = run('compare', f('b.json'), f('a.json'), f('a2.json'), '--json'); assert.equal(JSON.parse(r.stdout).twice.of, 'B');
  r = run('compare', f('b.json'), f('s.json'), f('a2.json'), '--twice-of', f('a.json'), '--json'); assert.equal(r.status, 0, r.stderr);
  const cs = JSON.parse(r.stdout); assert.equal(cs.twice.of, 'another chart');
  assert.equal(cs.rows.find(q => q.id === 'openerFacing3Bet.call BB').kind, 'apart'); assert.equal(cs.rows.find(q => q.id === 'isoRaiserFacingReRaise.call BB').kind, 'detail');
  assert.equal(cs.rows.find(q => q.id === 'threeBettorFacing4Bet.fiveBetAllIn SB').kind, 'detail'); assert.notEqual(cs.rows.find(q => q.id === 'threeBettorFacing4Bet.fiveBet SB').kind, 'detail'); assert.match(cs.twice.note, /the twice-iterations solve of another chart: the noise of a\.json is used for this pair/);
  assert.ok(cs.rows.filter(q => q.kind === 'apart').length >= 4);
  // refusals
  r = run('compare', f('a.json'), f('b.json'), f('a3.json')); assert.equal(r.status, 1); assert.match(r.stderr, /a3\.json has \d+ iterations, not twice the \d+ of /);
  r = run('compare', f('a.json'), f('s.json'), f('b.json')); assert.equal(r.status, 1); assert.match(r.stderr, /is not one of the two charts .* solved with twice the iterations/);
  r = run('compare', f('fixed.json'), f('a.json'), f('a2.json'), '--json'); assert.equal(r.status, 0, r.stderr);   // fixed: b's configuration, 100 iterations
  assert.match(JSON.parse(r.stdout).reason, /^not compared: A \(fixed\.json\): not solved with the stop rule/);
  const hi = { ...a, exploitabilityPacked: 0.0021 }; fs.writeFileSync(f('hi.json'), JSON.stringify(hi));
  r = run('compare', f('hi.json'), f('b.json'), f('a2.json'), '--json'); assert.match(JSON.parse(r.stdout).reason, /^not compared: A \(hi\.json\): packed exploitability 0\.0021 bb \(above 0\.002\)/);
  const lie = { ...a, exploitabilityPacked: 0.0015 }; fs.writeFileSync(f('lie.json'), JSON.stringify(lie));
  r = run('compare', f('lie.json'), f('b.json'), f('a2.json'), '--json'); assert.match(JSON.parse(r.stdout).reason, /does not load to its recorded exploitability/);
  // --twice-of another chart: that chart passes the gate of a and b (stop rule, 0.002 bb, loads to its value)
  const notStop = { ...a, stopRule: { iterations: a.iterations } }; fs.writeFileSync(f('notstop.json'), JSON.stringify(notStop));
  for (const [x, re] of [['hi.json', /^not compared: twice-of \(hi\.json\): packed exploitability 0\.0021 bb \(above 0\.002\)$/], ['lie.json', /^not compared: twice-of \(lie\.json\): does not load to its recorded exploitability/], ['notstop.json', /^not compared: twice-of \(notstop\.json\): not solved with the stop rule/]]) {
    r = run('compare', f('b.json'), f('s.json'), f('a2.json'), '--twice-of', f(x), '--json'); assert.equal(r.status, 0, r.stderr);
    const o = JSON.parse(r.stdout); assert.equal(o.compared, false, x); assert.equal(o.twice.of, 'another chart'); assert.match(o.reason, re);
  }
  r = run('compare', f('a.json'), f('b.json')); assert.equal(r.status, 2);
  r = run('stats', f('a.json'), '--bogus', '1'); assert.equal(r.status, 1); assert.match(r.stderr, /Unknown option --bogus for stats/);
});

test('5.20 C4 the comparisons of the plan, the chart names, report without charts', (t) => {
  const P = C4.plan();
  assert.equal(P.length, 14);
  const ids = P.map(p => p.id);
  for (const n of [6, 8]) {
    assert.ok(ids.includes('(i) ' + n + ' seats') && ids.includes('(iii) ' + n + ' seats'));
    const i = P.find(p => p.id === '(i) ' + n + ' seats');
    assert.deepEqual([i.a, i.b, i.twice], ['c4-' + n + '-100-none-norake.json', 'c4-' + n + '-100-ante01-norake.json', 'c4-' + n + '-100-none-norake-x2.json']);
    for (const S of [100, 200]) { const p = P.find(q => q.id === '(ii) ' + n + ' seats ' + S + ' bb'); assert.deepEqual([p.a, p.b, p.twice], ['c4-' + n + '-' + S + '-none-rake5cap3.json', 'c4-' + n + '-' + S + '-none-norake.json', 'c4-' + n + '-' + S + '-none-rake5cap3-x2.json']); }
    const s = P.find(p => p.id === '(iii) ' + n + ' seats');
    assert.deepEqual([s.a, s.b, s.twice], ['c4-' + n + '-100-none-rake5cap3-straddle.json', 'c4-' + n + '-100-none-rake5cap3.json', 'c4-' + n + '-100-none-rake5cap3-straddle-x2.json']);
    const iv = P.filter(p => p.part === 'iv' && p.n === n);
    assert.deepEqual(iv.map(p => [p.a, p.b]), [[100, 150], [150, 200], [200, 250]].map(([x, y]) => ['c4-' + n + '-' + x + '-none-rake5cap3.json', 'c4-' + n + '-' + y + '-none-rake5cap3.json']));
    // the twice chart of each pair is one of its two charts: the 100 bb -x2 for 100-150, the 200 bb -x2 for 150-200 and 200-250
    assert.deepEqual(iv.map(p => p.twice), [100, 200, 200].map(S => 'c4-' + n + '-' + S + '-none-rake5cap3-x2.json'));
    for (const p of iv) { assert.equal(p.twiceOf, undefined); assert.ok([p.a, p.b].includes(p.twice.replace('-x2', '')), p.id); }
  }
  assert.deepEqual(C4.cfgOfName('c4-6-100-ante01-norake.json'), { n: 6, stack: 100, model: 'cash-5.20-v1', anteType: 'classic', ante: 0.1 });
  assert.deepEqual(C4.cfgOfName('c4-8-100-none-rake5cap3-straddle-x2.json', { rake: { growth: { 100: 1.3 } } }), { n: 8, stack: 100, model: 'cash-5.20-v1', rake: { rate: 0.05, cap: 3, growth: { 100: 1.3 } }, straddle: true });
  assert.throws(() => C4.cfgOfName('c4-6-100-ante02-norake.json'), /Not a C4 chart name/);
  const d = tmp(t), log = console.log; console.log = () => {};
  try { const o = C4.report(d); assert.equal(o.comparisons.length, 14); assert.ok(o.comparisons.every(c => c.compared === false && /^missing: /.test(c.reason))); }
  finally { console.log = log; }
  assert.ok(fs.existsSync(path.join(d, 'c4-summary.txt')) && fs.existsSync(path.join(d, 'c4-summary.json')));
});
