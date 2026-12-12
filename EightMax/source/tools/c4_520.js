// EightMax 5.20, plan rule C4: how the ranges of the cash-model charts change (charts of tools/gen_deep520.js chart,
// model cash-5.20-v1, 5.18 rules, 6 and 8 seats).
//
//   node c4_520.js stats <chart.json> [--out <stats.json>] [--json]
//        every C4 statistic of one chart, per position label, in points (percent), reach-weighted as tools/pf519.js
//        chartStats (whose numbers it takes for the first-in, facing-an-open and flop rows): first-in raise, limp and
//        all-in; facing an open, not yet entered: call and 3-bet (every raise); the opener facing a 3-bet: call and 4-bet
//        (every raise), the opener being the player who made the first raise with no limper before it (no voluntary call
//        at level 0: the big blind's isolation raise over a small-blind limp is not an open); the 3-bettor facing a 4-bet
//        (the second raiser of such a line; limp-reraise lines are left out of this spot): call and 5-bet (the plan's row:
//        every raise at level 3, below all-in and all-in together), with the 5-bet below all-in and the 5-bet all-in
//        apart as listed detail; the iso-raiser facing a re-raise (the big blind after small blind limp, big blind
//        raise, small blind re-raise; its own rows, listed detail): call and re-raise (every raise); of the flops seen
//        without an all-in the heads-up, three-way and four-way shares, and the probability of a flop without an all-in.
//        A row is zero by construction where the tree never offers its action in that spot (or for the plan's named
//        rows); a spot the tree does not have is "never faced". Detail rows are listed and never compared under the rule
//        (nor counted in the noise).
//   node c4_520.js compare <a.json> <b.json> <twice.json> [--label L] [--twice-of <chart.json>] [--out <cmp.json>] [--json]
//        plan C4 on two charts of the same seats: both must be solved with the library's stop rule to a packed
//        exploitability <= 0.002 bb and load to it (checked by loading them), else "not compared". twice.json is a or b
//        solved with twice the iterations (--twice-of: of another chart of the same seats, which must pass the same gate;
//        plan C4 does not need it). The noise is the largest move of any statistic under the rule between that chart
//        and its twice-iterations solve; a difference A - B is a CHANGE only if it is at
//        least 2 points and larger than the noise; smaller ones are listed and not interpreted. Rows zero by construction
//        in either chart are marked so and not compared; detail rows are listed and not compared; positions are compared
//        by label; when one chart is straddled, the straddler's rows, the big blind's first-in rows and its opener rows
//        (the opener facing a 3-bet: its open is a first-in raise, new with a straddle) are listed apart.
//   node c4_520.js report <dir>
//        every comparison of plan C4 (6 and 8 seats) from the charts c4-<n>-<S>-<ante>-<rake>[-straddle][-x2].json in
//        <dir> (tools/c4charts520.sh); writes <dir>/c4-summary.txt and <dir>/c4-summary.json. A comparison whose charts
//        are not there is listed as missing. Each chart's configuration is checked against its file name.
'use strict';
const pf = require('./pf519.js');   // visit and chartStats; loads web/lib_deep.js
const gd = require('./gen_deep520.js');
const EM = globalThis.EM;
const fs = require('fs'), path = require('path');
const NC = 169, MODEL = gd.MODEL, LIMIT = gd.LIMIT, K = EM.DEEP_KIND, pi = EM.initPushFoldTables().pi;
const MIN_POINTS = 2;

// ---------------- the statistics of one chart ----------------
// spots of a decision node: [group, row -> is the action of a row] for the seat to act
const GROUPS = {
  firstIn: { raise: a => a.kind === K.RAISE, limp: a => a.kind === K.CALL, allIn: a => a.kind === K.JAM },
  facingAnOpen: { call: a => a.kind === K.CALL, threeBet: a => a.kind >= K.RAISE },
  openerFacing3Bet: { call: a => a.kind === K.CALL, fourBet: a => a.kind >= K.RAISE },
  threeBettorFacing4Bet: { call: a => a.kind === K.CALL, fiveBet: a => a.kind >= K.RAISE, fiveBetBelowAllIn: a => a.kind === K.RAISE, fiveBetAllIn: a => a.kind === K.JAM },
  isoRaiserFacingReRaise: { call: a => a.kind === K.CALL, reRaise: a => a.kind >= K.RAISE }
};
// the groups whose numbers this tool computes (the others are tools/pf519.js chartStats's)
const OWN = ['openerFacing3Bet', 'threeBettorFacing4Bet', 'isoRaiserFacingReRaise'];
// rows that are listed with their values and differences but not compared under the rule (and not in the noise)
const DETAIL = { isoRaiserFacingReRaise: 'the iso-raiser facing a re-raise (after a small-blind limp): not an open; its own rows, listed detail',
  'threeBettorFacing4Bet.fiveBetBelowAllIn': 'part of the 5-bet row (every raise at level 3), which is compared: listed detail',
  'threeBettorFacing4Bet.fiveBetAllIn': 'part of the 5-bet row (every raise at level 3), which is compared: listed detail' };
const detailOf = (g, r) => DETAIL[g + '.' + r] || DETAIL[g] || null;
const FLOP_ROWS = ['headsUp', 'threeWay', 'fourWay', 'withoutAllIn'];
// the raisers of a line in order (every raise or all-in in the tree raises the level by one) and whether a voluntary
// call came before the first raise (a limp: a call at level 0)
function lineShape(line) {
  const raisers = []; let limped = false;
  for (const e of line) { if (e.kind >= K.RAISE) raisers.push(e.x); else if (e.kind === K.CALL && raisers.length === 0) limped = true; }
  return { raisers, limped };
}
// the spot of a decision node for the seat to act. The opener made the first raise with no limper before it: after a
// limp the first raise is an isolation raise (the big blind over the small blind's limp), reported as its own rows;
// the 3-bettor spot is the second raiser of an opened line facing the third raise (limp-reraise lines are left out).
function groupOf(nd) {
  const x = nd.x;
  if (nd.lvl === 0 && nd.vol.length === 0) return 'firstIn';
  if (nd.lvl === 1 && !nd.vol.includes(x)) return 'facingAnOpen';
  const { raisers: r, limped } = lineShape(nd.line);
  if (nd.lvl === 2 && r[0] === x) return limped ? 'isoRaiserFacingReRaise' : 'openerFacing3Bet';
  if (nd.lvl === 3 && r[1] === x && !limped) return 'threeBettorFacing4Bet';
  return null;
}
function chartStats(m, info) {
  const n = m.n, P = m.positions, base = pf.chartStats(m);
  const strad = m.straddle === true, sb = n - 2, bb = n - 1;
  // structure: does the tree have the spot (nodes) and does it offer the row's action there (offered)
  const tree = {}, mass = {}, act = {};
  for (const g of Object.keys(GROUPS)) {
    tree[g] = { nodes: new Array(n).fill(0), offered: {} }; mass[g] = new Float64Array(n); act[g] = {};
    for (const r of Object.keys(GROUPS[g])) { tree[g].offered[r] = new Array(n).fill(0); act[g][r] = new Float64Array(n); }
  }
  for (const nd of m.nodes) {
    if (nd.type !== 0) continue;
    const g = groupOf(nd); if (!g) continue;
    tree[g].nodes[nd.x]++;
    for (const [r, is] of Object.entries(GROUPS[g])) if (nd.acts.some(is)) tree[g].offered[r][nd.x]++;
  }
  const flopNodes = [0, 0, 0, 0, 0];
  for (const nd of m.nodes) if (nd.type === 2 && !nd.allIn) flopNodes[nd.players.length]++;
  // the spots of this tool, reach-weighted as chartStats (the share of the reach-weighted hands at each node, by its mass)
  pf.visit(m, (nd, reach, ms) => {
    if (nd.type !== 0) return;
    const g = groupOf(nd); if (!OWN.includes(g)) return;
    const x = nd.x, rx = reach[x], nA = nd.acts.length, pr = new Float64Array(nA); let den = 0;
    for (let h = 0; h < NC; h++) { const w = pi[h] * rx[h]; den += w; for (let a = 0; a < nA; a++) pr[a] += w * nd.avg[a * NC + h]; }
    mass[g][x] += ms;
    nd.acts.forEach((a, i) => { for (const [r, is] of Object.entries(GROUPS[g])) if (is(a)) act[g][r][x] += ms * pr[i] / den; });
  });
  const value = {
    firstIn: base.firstIn, facingAnOpen: base.facingAnOpen,
  };
  const howOften = { facingAnOpen: base.facingAnOpen.howOften };
  for (const g of OWN) { value[g] = {}; howOften[g] = Array.from(mass[g]); for (const r of Object.keys(GROUPS[g])) value[g][r] = Array.from(act[g][r], (v, x) => (mass[g][x] > 0 ? v / mass[g][x] * 100 : null)); }
  // the rows the plan names as zero by construction (each must also be one by the tree: checked below)
  const named = (g, r, x) => {
    if (g === 'firstIn' && r === 'allIn' && m.stack >= 30) return 'first-in all-in at 30 bb effective or more';
    if (g === 'firstIn' && strad && x === 0) return "the straddler's first-in (straddled chart)";
    if (g === 'firstIn' && r === 'limp' && strad) return 'every limp in a straddled chart';
    if (g === 'firstIn' && r === 'limp' && x !== sb) return 'limps other than by the small blind';
    return null;
  };
  const rows = [], warnings = [];
  for (const g of Object.keys(GROUPS)) for (const r of Object.keys(GROUPS[g])) for (let x = 0; x < n; x++) {
    const nodes = tree[g].nodes[x], offered = tree[g].offered[r][x], v = value[g][r][x], nm = named(g, r, x);
    let status = 'value', reason = null;
    if (nm && (nodes > 0 || (strad && x === 0))) { status = 'by construction'; reason = nm; if (offered > 0) warnings.push(g + '.' + r + ' ' + P[x] + ': the plan calls it zero by construction (' + nm + ') but the tree offers it at ' + offered + ' nodes'); }
    else if (nodes === 0) { status = 'never faced'; reason = 'the tree has no such spot'; }
    else if (offered === 0) { status = 'by construction'; reason = 'the tree never offers it there (' + nodes + ' nodes)'; }
    else if (v == null) { status = 'not reached'; reason = 'the spot has no reach'; }
    rows.push({ id: g + '.' + r + ' ' + P[x], group: g, row: r, seat: x, position: P[x], value: v, status, reason, nodes, offered, howOften: howOften[g] ? howOften[g][x] : null,
      detail: !!detailOf(g, r), straddler: strad && x === 0, bbFirstIn: g === 'firstIn' && x === bb, bbOpener: g === 'openerFacing3Bet' && x === bb });
  }
  const fl = base.flops, fv = { headsUp: fl.headsUp, threeWay: fl.threeWay, fourWay: fl.fourWay, withoutAllIn: fl.withoutAllIn * 100 };
  for (const r of FLOP_ROWS) {
    const k = { headsUp: 2, threeWay: 3, fourWay: 4 }[r];
    let status = 'value', reason = null;
    if (r === 'fourWay' && m.maxIn === 3) { status = 'by construction'; reason = 'four-way shares (maxIn 3)'; if (flopNodes[4] > 0) warnings.push('flops.fourWay: maxIn 3 but the tree has four-way flops'); }
    else if (k && flopNodes[k] === 0) { status = 'by construction'; reason = 'the tree has no such flop'; }
    rows.push({ id: 'flops.' + r, group: 'flops', row: r, seat: null, position: null, value: fv[r], status, reason, nodes: k ? flopNodes[k] : null, detail: false, straddler: false, bbFirstIn: false, bbOpener: false });
  }
  return { file: info.file, n, stack: m.stack, positions: P, straddle: strad, straddler: strad ? P[0] : null, maxIn: m.maxIn, cold: m.cold, rake: m.rake, growth: m.growth, cfg: info.cfg,
    iterations: info.iterations, stopRule: info.stopRule, exploitabilityPacked: info.exploitabilityPacked, loadsTo: info.loadsTo, rows, warnings };
}

const cache = new Map();
function readChart(file) {
  const f = path.resolve(file);
  if (cache.has(f)) return cache.get(f);
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (j.model !== MODEL || !j.cfg || j.cfg.model !== MODEL || typeof j.pack !== 'string') throw new Error(file + ' is not a chart of the model ' + MODEL + ' (tools/gen_deep520.js chart)');
  const m = EM.DeepTree(j.cfg); m.load(j.pack);
  const info = { file: f, cfg: j.cfg, iterations: j.iterations, stopRule: j.stopRule, exploitabilityPacked: j.exploitabilityPacked };
  const st = chartStats(m, info);
  st.loadsTo = info.loadsTo = m.exploitability();   // after the statistics (it refreshes the average strategy)
  const c = { j, st };
  cache.set(f, c);
  return c;
}
function stats(file) { return readChart(file).st; }

// ---------------- the rule ----------------
const sameCfg = (x, y) => JSON.stringify(x) === JSON.stringify(y);
// why a chart cannot be compared (null: it can)
function notComparable(st) {
  if (!st.stopRule || st.stopRule.packedAtMost !== LIMIT) return 'not solved with the stop rule (' + JSON.stringify(st.stopRule) + ')';
  if (!(st.exploitabilityPacked <= LIMIT)) return 'packed exploitability ' + st.exploitabilityPacked + ' bb (above ' + LIMIT + ')';
  if (st.loadsTo !== st.exploitabilityPacked) return 'does not load to its recorded exploitability (' + st.exploitabilityPacked + ' recorded, ' + st.loadsTo + ' loaded)';
  return null;
}
const usable = (r) => r.status === 'value';
// the largest move of any statistic under the rule (detail rows are not) between a chart and its twice-iterations solve
function largestMove(sa, sb) {
  const byId = new Map(sb.rows.map(r => [r.id, r]));
  let best = { move: 0, id: null, rows: 0 };
  for (const r of sa.rows) {
    const q = byId.get(r.id);
    if (!q || r.detail || q.detail || !usable(r) || !usable(q)) continue;
    best.rows++;
    const d = Math.abs(r.value - q.value);
    if (d > best.move) best = { move: d, id: r.id, rows: best.rows, from: r.value, to: q.value };
  }
  return best;
}
// a difference d (points) against the noise: a change only if |d| >= 2 and |d| > noise
const isChange = (d, noise) => Math.abs(d) >= MIN_POINTS && Math.abs(d) > noise;
// the rule on statistics (charts already checked): rows of a and b, the noise; every row classified
function compareStats(sa, sb, noise) {
  if (sa.n !== sb.n) throw new Error('The two charts have different seats (' + sa.n + ' and ' + sb.n + ')');
  const oneStrad = sa.straddle !== sb.straddle, byId = new Map(sb.rows.map(r => [r.id, r])), rows = [];
  for (const ra of sa.rows) {
    const rb = byId.get(ra.id), o = { id: ra.id, group: ra.group, row: ra.row, position: ra.position, a: ra.value, b: rb ? rb.value : null, statusA: ra.status, statusB: rb ? rb.status : 'missing' };
    if (oneStrad && (ra.straddler || rb.straddler || ra.bbFirstIn || ra.bbOpener)) { o.kind = 'apart'; o.reason = ra.straddler || rb.straddler ? "the straddler's row" : ra.bbFirstIn ? "the big blind's first-in (new with a straddle)" : "the big blind as opener (its first-in raise, new with a straddle)"; if (ra.status !== 'value' || rb.status !== 'value') o.reason += ' (' + (ra.status !== 'value' ? 'A: ' + ra.status : '') + (ra.status !== 'value' && rb.status !== 'value' ? ', ' : '') + (rb.status !== 'value' ? 'B: ' + rb.status : '') + ')'; }
    else if ((ra.detail || rb.detail) && !(ra.status === 'never faced' && rb.status === 'never faced')) { o.kind = 'detail'; o.reason = detailOf(ra.group, ra.row) || 'listed detail'; if (usable(ra) && usable(rb)) o.diff = ra.value - rb.value; else o.reason += ' (' + (usable(ra) ? '' : 'A: ' + ra.status) + (!usable(ra) && !usable(rb) ? ', ' : '') + (usable(rb) ? '' : 'B: ' + rb.status) + ')'; }
    else if (ra.status === 'by construction' || rb.status === 'by construction') { o.kind = 'by construction'; o.reason = ra.status === 'by construction' ? ra.reason : rb.reason; }
    else if (ra.status === 'never faced' && rb.status === 'never faced') { o.kind = 'never faced'; o.reason = ra.reason; }
    else if (!usable(ra) || !usable(rb)) { o.kind = 'not available'; o.reason = (usable(ra) ? '' : 'A: ' + ra.status) + (!usable(ra) && !usable(rb) ? ', ' : '') + (usable(rb) ? '' : 'B: ' + rb.status); }
    else { o.kind = 'compared'; o.diff = ra.value - rb.value; o.change = isChange(o.diff, noise); }
    rows.push(o);
  }
  return rows;
}
function compare(fa, fb, ftwice, opt = {}) {
  const A = readChart(fa).st, B = readChart(fb).st, T = readChart(ftwice).st;
  const out = { rule: 'C4', label: opt.label || null, difference: 'A - B, in points', minPoints: MIN_POINTS, limit: LIMIT,
    a: brief(A), b: brief(B), twice: brief(T) };
  if (A.n !== B.n) throw new Error('The two charts have different seats (' + A.n + ' and ' + B.n + ')');
  // the chart the twice-iterations solve doubles: a, b, or (--twice-of) another chart (gated as a and b below)
  let O, of;
  if (opt.twiceOf) { O = readChart(opt.twiceOf).st; of = path.resolve(opt.twiceOf) === A.file ? 'A' : path.resolve(opt.twiceOf) === B.file ? 'B' : 'another chart'; }
  else if (sameCfg(T.cfg, A.cfg)) { O = A; of = 'A'; }
  else if (sameCfg(T.cfg, B.cfg)) { O = B; of = 'B'; }
  else throw new Error(ftwice + ' is not one of the two charts (its configuration is neither) solved with twice the iterations; for the twice-iterations solve of another chart give --twice-of <chart.json>');
  if (!sameCfg(T.cfg, O.cfg)) throw new Error(ftwice + ' does not have the configuration of ' + O.file);
  if (O.n !== A.n) throw new Error(O.file + ' (--twice-of) has ' + O.n + ' seats, the two charts ' + A.n);
  if (!(T.stopRule && T.stopRule.iterations === 2 * O.iterations && T.iterations === 2 * O.iterations)) throw new Error(ftwice + ' has ' + T.iterations + ' iterations, not twice the ' + O.iterations + ' of ' + O.file);
  out.twice.of = of; out.twice.ofFile = O.file; out.twice.ofIterations = O.iterations;
  if (of === 'another chart') out.twice.note = 'the twice-iterations solve of another chart: the noise of ' + path.basename(O.file) + ' is used for this pair';
  const gated = [['A', A], ['B', B]].concat(of === 'another chart' ? [['twice-of', O]] : []);
  const why = gated.map(([k, s]) => { const w = notComparable(s); return w ? k + ' (' + path.basename(s.file) + '): ' + w : null; }).filter(Boolean);
  for (const s of new Set([A, B, T, O])) for (const w of s.warnings) out.warnings = (out.warnings || []).concat(path.basename(s.file) + ': ' + w);
  if (why.length) { out.compared = false; out.reason = 'not compared: ' + why.join('; '); return out; }
  const mv = largestMove(O, T);
  out.compared = true;
  out.noise = { largestMove: mv.move, statistic: mv.id, chart: mv.from, twice: mv.to, statistics: mv.rows };
  out.threshold = Math.max(MIN_POINTS, mv.move);
  out.rows = compareStats(A, B, mv.move);
  out.changes = out.rows.filter(r => r.kind === 'compared' && r.change).map(r => r.id);
  out.counts = {}; for (const r of out.rows) { const k = r.kind === 'compared' ? (r.change ? 'change' : 'not interpreted') : r.kind; out.counts[k] = (out.counts[k] || 0) + 1; }
  return out;
}
function brief(s) { return { file: s.file, n: s.n, stack: s.stack, straddle: s.straddle, rake: s.rake, growth: s.growth, cfg: s.cfg, iterations: s.iterations, exploitabilityPacked: s.exploitabilityPacked, loadsTo: s.loadsTo }; }

// ---------------- text ----------------
const f1 = (v) => (v == null ? '-' : v.toFixed(1));
const sg = (d) => (d >= 0.005 ? '+' : '') + (Math.abs(d) < 0.005 ? 0 : d).toFixed(2);   // two decimals: the rule's 2 points
const ROW_NAMES = {
  'firstIn.raise': 'first in: raise', 'firstIn.limp': 'first in: limp', 'firstIn.allIn': 'first in: all-in',
  'facingAnOpen.call': 'facing an open: call', 'facingAnOpen.threeBet': 'facing an open: 3-bet',
  'openerFacing3Bet.call': 'opener facing a 3-bet: call', 'openerFacing3Bet.fourBet': 'opener facing a 3-bet: 4-bet',
  'threeBettorFacing4Bet.call': '3-bettor facing a 4-bet: call', 'threeBettorFacing4Bet.fiveBet': '3-bettor facing a 4-bet: 5-bet', 'threeBettorFacing4Bet.fiveBetBelowAllIn': '3-bettor facing a 4-bet: 5-bet below all-in', 'threeBettorFacing4Bet.fiveBetAllIn': '3-bettor facing a 4-bet: 5-bet all-in',
  'isoRaiserFacingReRaise.call': 'iso-raiser facing a re-raise: call', 'isoRaiserFacingReRaise.reRaise': 'iso-raiser facing a re-raise: re-raise',
  'flops.headsUp': 'flops: heads-up share', 'flops.threeWay': 'flops: three-way share', 'flops.fourWay': 'flops: four-way share', 'flops.withoutAllIn': 'P(flop without an all-in)'
};
const nameOf = (r) => ROW_NAMES[r.group + '.' + r.row] + (r.position ? ' ' + r.position : '');
function statsText(st) {
  const L = [], P = st.positions, cell = (r) => (r.status === 'value' ? f1(r.value) : r.status === 'by construction' ? 'bc' : r.status === 'never faced' ? '.' : 'n/r').padStart(7);
  L.push(path.basename(st.file) + ': ' + st.n + ' seats, ' + st.stack + ' bb, ' + (st.rake ? 'rake ' + (st.rake.rate * 100) + '%' + (st.rake.cap != null ? ' capped at ' + st.rake.cap + ' bb' : '') + ', growth ' + st.growth : 'no rake') +
    (st.cfg.anteType ? ', ' + st.cfg.anteType + ' ante ' + st.cfg.ante : ', no ante') + (st.straddle ? ', straddle (' + st.straddler + ')' : '') + ', maxIn ' + st.maxIn + (st.cold ? ', cold' : '') +
    '; ' + st.iterations + ' iterations, packed exploitability ' + st.exploitabilityPacked.toFixed(5) + ' bb (loads to ' + st.loadsTo.toFixed(5) + ')');
  L.push('  points; bc = zero by construction, . = never faced, n/r = not reached; (detail) = listed, not compared under the rule');
  L.push('  opener: the first raise with no limper before it; limp-reraise lines are left out of the 3-bettor spot; the iso-raiser facing a re-raise is its own rows' + (st.straddle ? "; straddled: the straddler's rows, the big blind's first-in and its opener rows are listed apart against an unstraddled chart" : ''));
  L.push('  ' + ''.padEnd(54) + P.map(p => p.padStart(7)).join(''));
  for (const g of Object.keys(GROUPS)) for (const r of Object.keys(GROUPS[g])) {
    const rs = st.rows.filter(q => q.group === g && q.row === r).sort((a, b) => a.seat - b.seat);
    L.push('  ' + (ROW_NAMES[g + '.' + r] + (detailOf(g, r) ? ' (detail)' : '')).padEnd(54) + rs.map(cell).join(''));
  }
  for (const r of st.rows.filter(q => q.group === 'flops')) L.push('  ' + ROW_NAMES['flops.' + r.row].padEnd(54) + (r.status === 'value' ? f1(r.value).padStart(7) : '     bc (' + r.reason + ')'));
  for (const w of st.warnings) L.push('  WARNING ' + w);
  return L.join('\n');
}
function compareText(c) {
  const L = [], b = (s) => path.basename(s.file) + ' (' + s.iterations + ' it, packed ' + s.exploitabilityPacked.toFixed(5) + ' bb)';
  L.push('C4' + (c.label ? ' ' + c.label : '') + ': A = ' + b(c.a) + ' against B = ' + b(c.b));
  L.push('  twice the iterations: ' + b(c.twice) + ', of ' + (c.twice.of === 'another chart' ? path.basename(c.twice.ofFile) : c.twice.of) + (c.twice.note ? ' (' + c.twice.note + ')' : ''));
  for (const w of c.warnings || []) L.push('  WARNING ' + w);
  if (!c.compared) { L.push('  ' + c.reason); return L.join('\n'); }
  L.push('  noise: the largest move between ' + path.basename(c.twice.ofFile) + ' and its twice-iterations solve is ' + c.noise.largestMove.toFixed(2) + ' points (' + c.noise.statistic + ': ' + f1(c.noise.chart) + ' -> ' + f1(c.noise.twice) + ', over ' + c.noise.statistics + ' statistics)');
  L.push('  a difference A - B is a CHANGE only if it is at least ' + MIN_POINTS + ' points and larger than ' + c.noise.largestMove.toFixed(2) + ' points');
  const cmp = c.rows.filter(r => r.kind === 'compared').sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff));
  const line = (r) => '    ' + nameOf(r).padEnd(50) + f1(r.a).padStart(7) + f1(r.b).padStart(7);
  L.push(('  changes (' + cmp.filter(r => r.change).length + '):').padEnd(54) + 'A'.padStart(7) + 'B'.padStart(7) + 'A - B'.padStart(7));
  for (const r of cmp.filter(r => r.change)) L.push(line(r) + sg(r.diff).padStart(7) + '  CHANGE');
  L.push('  smaller differences, listed and not interpreted (' + cmp.filter(r => !r.change).length + '):');
  for (const r of cmp.filter(r => !r.change)) L.push(line(r) + sg(r.diff).padStart(7));
  const apart = c.rows.filter(r => r.kind === 'apart');
  if (apart.length) { L.push('  listed apart (straddle; not compared):'); for (const r of apart) L.push(line(r) + '  ' + r.reason); }
  const det = c.rows.filter(r => r.kind === 'detail');
  if (det.length) { L.push('  listed detail, not compared under the rule (' + det.length + '):'); for (const r of det) L.push(line(r) + (r.diff != null ? sg(r.diff).padStart(7) : '      -') + '  ' + r.reason); }
  const bc = c.rows.filter(r => r.kind === 'by construction');
  L.push('  zero by construction, not compared (' + bc.length + '): ' + bc.map(r => nameOf(r) + ' [' + r.reason + ']').join('; '));
  const na = c.rows.filter(r => r.kind === 'not available');
  if (na.length) L.push('  not available in one chart, not compared (' + na.length + '): ' + na.map(r => nameOf(r) + ' [' + r.reason + ']').join('; '));
  const nf = c.rows.filter(r => r.kind === 'never faced');
  if (nf.length) L.push('  never faced in either chart (' + nf.length + '): ' + nf.map(nameOf).join('; '));
  return L.join('\n');
}

// ---------------- the comparisons of plan C4 ----------------
const nameOfChart = (n, S, ante, rake, strad, x2) => 'c4-' + n + '-' + S + '-' + ante + '-' + rake + (strad ? '-straddle' : '') + (x2 ? '-x2' : '') + '.json';
function plan() {
  const L = [];
  for (const n of [6, 8]) {
    const c = (S, ante, rake, strad, x2) => nameOfChart(n, S, ante, rake, strad, x2);
    L.push({ id: '(i) ' + n + ' seats', part: 'i', n, label: '(i) ' + n + ' seats, 100 bb, no rake: no ante against the 0.1 bb classic ante', a: c(100, 'none', 'norake'), b: c(100, 'ante01', 'norake'), twice: c(100, 'none', 'norake', false, true) });
    for (const S of [100, 200]) L.push({ id: '(ii) ' + n + ' seats ' + S + ' bb', part: 'ii', n, label: '(ii) ' + n + ' seats, ' + S + ' bb: rake 5% capped at 3 bb against no rake', a: c(S, 'none', 'rake5cap3'), b: c(S, 'none', 'norake'), twice: c(S, 'none', 'rake5cap3', false, true) });
    L.push({ id: '(iii) ' + n + ' seats', part: 'iii', n, label: '(iii) ' + n + ' seats, 100 bb, raked: straddle against none', a: c(100, 'none', 'rake5cap3', true), b: c(100, 'none', 'rake5cap3'), twice: c(100, 'none', 'rake5cap3', true, true) });
    const D = [100, 150, 200, 250];
    // (iv): the twice-iterations solve of a chart of the pair: the 100 bb raked -x2 for 100-150, the 200 bb raked -x2 (of (ii)) for 150-200 and 200-250
    for (let i = 0; i + 1 < D.length; i++) L.push({ id: '(iv) ' + n + ' seats ' + D[i] + '-' + D[i + 1] + ' bb', part: 'iv', n, label: '(iv) ' + n + ' seats, raked: ' + D[i] + ' bb against ' + D[i + 1] + ' bb', a: c(D[i], 'none', 'rake5cap3'), b: c(D[i + 1], 'none', 'rake5cap3'), twice: c(D[i] < 150 ? 100 : 200, 'none', 'rake5cap3', false, true) });
  }
  return L;
}
// the configuration a file name stands for (gen_deep520.js cfgOf; a raked chart's growth is taken from the chart)
function cfgOfName(name, cfg) {
  const m = /^c4-(\d+)-(\d+)-(none|ante01)-(norake|rake5cap3)(-straddle)?(-x2)?\.json$/.exec(name);
  if (!m) throw new Error('Not a C4 chart name: ' + name);
  const o = {}; if (m[3] === 'ante01') o.ante = 'classic:0.1';
  if (m[4] === 'rake5cap3') { o.rate = '0.05'; o.cap = '3'; }
  if (m[5]) o.straddle = true;
  const want = gd.cfgOf(o, +m[1], +m[2]);
  if (want.rake && cfg && cfg.rake && cfg.rake.growth !== undefined) want.rake.growth = cfg.rake.growth;
  return want;
}
function report(dir) {
  const comps = [], problems = [], raked = new Map();
  const there = (f) => fs.existsSync(path.join(dir, f));
  const check = (f) => {
    const j = readChart(path.join(dir, f)).st;
    if (!sameCfg(j.cfg, cfgOfName(f, j.cfg))) throw new Error(f + ': its configuration ' + JSON.stringify(j.cfg) + ' is not the one of its name ' + JSON.stringify(cfgOfName(f, j.cfg)));
    if (j.cfg.rake) raked.set(f, JSON.stringify(j.cfg.rake));
  };
  for (const p of plan()) {
    const files = [p.a, p.b, p.twice].concat(p.twiceOf && p.twiceOf !== p.a ? [p.twiceOf] : []);
    const missing = files.filter(f => !there(f));
    const head = { id: p.id, part: p.part, n: p.n, label: p.label, files: { a: p.a, b: p.b, twice: p.twice, ...(p.twiceOf ? { twiceOf: p.twiceOf } : {}) } };
    if (missing.length) { comps.push({ ...head, compared: false, missing, reason: 'missing: ' + missing.join(', ') }); continue; }
    try {
      files.forEach(check);
      const c = compare(path.join(dir, p.a), path.join(dir, p.b), path.join(dir, p.twice), { label: p.label, twiceOf: p.twiceOf ? path.join(dir, p.twiceOf) : undefined });
      comps.push({ ...head, ...c });
    } catch (e) { problems.push(p.id + ': ' + e.message); comps.push({ ...head, compared: false, reason: 'refused: ' + e.message }); }
  }
  const rakes = [...new Set(raked.values())];
  if (rakes.length > 1) problems.push('the raked charts do not share one rake and growth: ' + [...raked].map(([f, r]) => f + ' ' + r).join('; '));
  for (const [f, r] of raked) if (JSON.parse(r).growth === undefined) problems.push(f + ': raked without a growth table (growth 1)');
  const out = { rule: 'C4', dir: path.resolve(dir), limit: LIMIT, minPoints: MIN_POINTS, difference: 'A - B, in points', rake: rakes.length === 1 ? JSON.parse(rakes[0]) : null,
    notes: ['(iv): the twice-iterations solve of the 100 bb raked chart for 100-150 bb, of the 200 bb raked chart (the -x2 of (ii)) for 150-200 and 200-250 bb; each is a chart of its pair',
      'the opener facing a 3-bet: the opener made the first raise with no limper before it (the big blind\'s isolation raise over a small-blind limp is not an open: the iso-raiser facing a re-raise is its own rows, listed detail and not compared under the rule); the 3-bettor facing a 4-bet: limp-reraise lines are left out',
      'straddle: the straddler\'s rows, the big blind\'s first-in rows and its opener rows (its open is a first-in raise, new with a straddle) are listed apart'],
    problems, comparisons: comps };
  const T = ['EightMax 5.20, plan C4 from the charts in ' + path.resolve(dir), 'A difference A - B is a CHANGE only if it is at least ' + MIN_POINTS + ' points and larger than the largest move between the chart and its twice-iterations solve; smaller ones are listed and not interpreted.', ...out.notes.map(x => 'Note ' + x)];
  if (out.rake) T.push('Rake of the raked charts: ' + JSON.stringify(out.rake));
  for (const p of problems) T.push('PROBLEM ' + p);
  for (const c of comps) { T.push(''); if (c.a) T.push(compareText(c)); else T.push('C4 ' + c.label + ': not compared (' + c.reason + ')'); }
  T.push('', 'Summary:');
  for (const c of comps) T.push('  ' + c.id.padEnd(26) + (c.compared ? (c.changes.length + ' changes: ' + (c.changes.join(', ') || 'none') + '; noise ' + c.noise.largestMove.toFixed(2) + ' points') : 'not compared (' + c.reason + ')'));
  fs.writeFileSync(path.join(dir, 'c4-summary.json'), JSON.stringify(out, null, 1));
  fs.writeFileSync(path.join(dir, 'c4-summary.txt'), T.join('\n') + '\n');
  console.log(T.join('\n'));
  return out;
}

module.exports = { chartStats, stats, compare, compareStats, largestMove, isChange, notComparable, report, plan, cfgOfName, MIN_POINTS };
if (require.main === module) {
  const argv = process.argv.slice(2), cmd = argv[0], pos = [], o = {};
  for (let i = 1; i < argv.length; i++) { if (argv[i] === '--json') o.json = true; else if (argv[i].startsWith('--')) { if (i + 1 >= argv.length) { console.error(argv[i] + ' needs a value'); process.exit(2); } o[argv[i].slice(2)] = argv[++i]; } else pos.push(argv[i]); }
  const known = { stats: ['out', 'json'], compare: ['label', 'twice-of', 'out', 'json'], report: [] }[cmd];
  const bad = known && Object.keys(o).find(k => !known.includes(k));
  try {
    if (bad) throw new Error('Unknown option --' + bad + ' for ' + cmd);
    if (cmd === 'stats' && pos.length === 1) { const st = stats(pos[0]); console.log(o.json ? JSON.stringify(st, null, 1) : statsText(st)); if (o.out) fs.writeFileSync(o.out, JSON.stringify(st, null, 1)); }
    else if (cmd === 'compare' && pos.length === 3) { const c = compare(pos[0], pos[1], pos[2], { label: o.label, twiceOf: o['twice-of'] }); console.log(o.json ? JSON.stringify(c, null, 1) : compareText(c)); if (o.out) fs.writeFileSync(o.out, JSON.stringify(c, null, 1)); }
    else if (cmd === 'report' && pos.length === 1) report(pos[0]);
    else { console.error('usage: node c4_520.js stats <chart.json> [--out f] [--json] | compare <a.json> <b.json> <twice.json> [--label L] [--twice-of <chart.json>] [--out f] [--json] | report <dir>'); process.exit(2); }
  } catch (e) { console.error(e.stack || String(e)); process.exit(1); }
}
