// EightMax 5.32, part 3 (release-5.32/plan-5.32.json part3_threeway): a three-way correction with one value per role.
//   model  pf-5.32-3r-v1   the 5.18 three-way estimate (estShare3, web/lib_deep.js unchanged) with a share d taken from
//                          the role seat (the first to act after the flop) and given to the other two seats in proportion
//                          to their estimated range means, so the three range-mean shares add up as before. Roles:
//                          SB = an open raise, the SB calls, the BB calls; BB = an open raise, a call by a seat that is
//                          not a blind, the BB calls. Other three-way pots have no role and are not corrected. With
//                          every value 0 the shares are the 5.18 estimate's, value for value.
//   NOT in the trainer: web/lib_deep.js keeps its bytes, so no chart is trained with this model in 5.32.
//
//   node pf532t.js fit    <5.29 results dir> <out.json>     shapes a and b, leave one pot out, the chosen values
//   node pf532t.js pots   <out.json>                         the 8 test pots by the plan's rule (shipped 5.18 charts)
//   node pf532t.js flops  <kit529 flops.json> <out.json>     the 32 test flops (seed 5320001)
//   node pf532t.js zero   [quick]                            rule P532: every three-way pot of the four charts, value 0
//   node pf532t.js report <dir> <kit dir> [quick]            rule H532 on the PC's results (tools/pc532t.js runs it)
'use strict';
const pf = require('./pf529.js');
const EM = require('./loadlib.js');
const P19 = require('./pf519.js');
const fs = require('fs'), path = require('path');
const NC = 169, pi = EM.initPushFoldTables().pi;
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), WP = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 1));
const MODEL = 'pf-5.32-3r-v1', D_MIN = -0.3, D_MAX = 0.3, D_STEP = 0.001;
const SEED_FLOPS = 5320001, SEED_H532 = 5320003, SEED_INFO = 5320004, NBOOT = 2000, CONVERGED = 0.01;
const REACH_MIN = P19.REACH_MIN;
// the 5.26 pot (plan-5.26.json item10_threeway): six-max 25 bb, HJ opens to 2, SB calls, BB calls
const POT_526 = { n: 6, S: 25, key: '1:Raise 2|4:Call 1.5|5:Call 1' };

// ---------------- roles ----------------
// the role of a three-way pot node of a chart with n seats: 'SB', 'BB' or null
function roleOf(nd, n) {
  if (nd.type !== 2 || nd.allIn || nd.players.length !== 3) return null;
  const v = nd.line.filter(e => e.kind !== 0), sb = n - 2, bb = n - 1, K = EM.DEEP_KIND;
  if (v.length !== 3 || v[0].kind !== K.RAISE || v[0].x >= sb || v[1].kind !== K.CALL || v[2].kind !== K.CALL || v[2].x !== bb) return null;
  if (v[1].x === sb) return 'SB';
  if (v[1].x < sb && v[1].x !== v[0].x) return 'BB';
  return null;
}

// ---------------- the model ----------------
// range mean of shares o over the range w(h) = pi(h) reach(h) (reach >= 0.001), the weight of tools/pf529.js
function rangeMean(o, reach) { let s = 0, d = 0; for (let h = 0; h < NC; h++) { if (!(reach[h] >= REACH_MIN)) continue; const w = pi[h] * reach[h]; s += w * o[h]; d += w; } return s / d; }
// move a seat's shares so that their range mean moves by g (g >= 0: towards 1; g < 0: towards 0), proportionally
function moveBy(o, S, g) {
  const out = new Float64Array(NC);
  if (g >= 0) { const k = g / (1 - S); for (let h = 0; h < NC; h++) out[h] = o[h] + k * (1 - o[h]); }
  else { const k = -g / S; for (let h = 0; h < NC; h++) out[h] = o[h] - k * o[h]; }
  return out;
}
// est: {seat: Float64Array(169)} the 5.18 estimate of the three seats; reach: {seat: array(169)}; R the role seat; d the
// share taken from R. Returns {shares, means, valid}; d === 0 returns the estimate's own arrays.
function corrected(est, reach, R, d) {
  const seats = Object.keys(est).map(Number);
  if (d === 0) return { shares: est, means: null, valid: true };
  const [b, c] = seats.filter(s => s !== R), S = {}; for (const s of seats) S[s] = rangeMean(est[s], reach[s]);
  const gb = d * S[b] / (S[b] + S[c]), gc = d * S[c] / (S[b] + S[c]);
  const valid = d <= S[R] && -d <= 1 - S[R] && gb <= 1 - S[b] && -gb <= S[b] && gc <= 1 - S[c] && -gc <= S[c];
  const shares = { [R]: moveBy(est[R], S[R], -d), [b]: moveBy(est[b], S[b], gb), [c]: moveBy(est[c], S[c], gc) };
  return { shares, means: { [R]: [S[R], S[R] - d], [b]: [S[b], S[b] + gb], [c]: [S[c], S[c] + gc] }, valid };
}
// for a pot loaded by tools/pf529.js loadPot: the role seat's corrected shares at d (null if a share would leave [0, 1])
function roleShares(Pt, d) {
  const m = Pt.meta, est = {}, reach = {};
  for (const s of m.order) { est[s] = Float64Array.from(m.estimate[s]); reach[s] = m.reach[s]; }
  const r = corrected(est, reach, m.first, d);
  return r.valid ? r.shares[m.first] : null;
}

// ---------------- the fit (plan part3_threeway.model.fit, shapeChoice) ----------------
const groupOf = (shape, pot) => (shape === 'a' ? pot.role : pot.role + ',' + pot.S);
function fitGroup(items, flopsOf) {
  // items: [{Pt, S}] the pots of one group with their solved shares; minimise the summed per-class MSE of the role seat
  if (!items.length) return { d: 0, empty: true };
  const obj = (d) => { let s = 0; for (const x of items) { const e = roleShares(x.Pt, d); if (!e) return Infinity; s += pf.mseOf(x.Pt, x.S, e); } return s; };
  const nG = Math.round((D_MAX - D_MIN) / D_STEP), G = []; for (let i = 0; i <= nG; i++) G.push(+(D_MIN + i * D_STEP).toFixed(3));
  const vals = G.map(obj); let bi = 0; for (let i = 1; i < G.length; i++) if (vals[i] < vals[bi]) bi = i;
  const d = pf.golden(obj, G[Math.max(0, bi - 1)], G[Math.min(G.length - 1, bi + 1)]);
  return { d, atBoundary: bi === 0 || bi === G.length - 1, objective: obj(d), objectiveAt0: obj(0), pots: items.map(x => x.pot.p) };
}
function loadFitPots(dir) {
  const out = [];
  for (const pot of pf.POTS) {
    const Pt = pf.loadPot(dir, pot); if (!Pt) throw new Error('no results for 5.29 pot ' + pot.p);
    const role = pot.caller === 'SB' ? 'SB' : 'BB', conv = convergence(Pt);
    out.push({ pot: { ...pot, role }, Pt, S: pf.shares(Pt, Pt.complete), Shalf: pf.shares(Pt, Pt.complete, 'half'), conv, counted: conv != null && conv < CONVERGED && Pt.complete.length === Pt.meta.flops.length });
  }
  return out;
}
function convergence(Pt) { const H = pf.shares(Pt, Pt.complete, 'half'), F = pf.shares(Pt, Pt.complete, 'full'); let s = 0, d = 0; for (let k = 0; k < NC; k++) { if (!(Pt.w[k] > 0) || H[k] == null || F[k] == null) continue; s += Pt.w[k] * Math.abs(H[k] - F[k]); d += Pt.w[k]; } return d > 0 ? s / d : null; }
function fitShape(shape, pots, exclude) {
  const groups = {}; for (const x of pots) { if (!x.counted || x.pot.p === exclude) continue; (groups[groupOf(shape, x.pot)] = groups[groupOf(shape, x.pot)] || []).push(x); }
  const names = shape === 'a' ? ['SB', 'BB'] : ['SB,25', 'SB,40', 'BB,25', 'BB,40'], out = {};
  for (const g of names) out[g] = fitGroup(groups[g] || []);
  return out;
}
function lopo(shape, pots) {
  const rows = [];
  for (const x of pots) {
    if (!x.counted) continue;
    const vals = fitShape(shape, pots, x.pot.p), d = vals[groupOf(shape, x.pot)].d, e = roleShares(x.Pt, d);
    rows.push({ p: x.pot.p, group: groupOf(shape, x.pot), d, mse: e ? pf.mseOf(x.Pt, x.S, e) : Infinity, mseAt0: pf.mseOf(x.Pt, x.S, x.Pt.est0) });
  }
  return { shape, rows, mean: rows.reduce((a, r) => a + r.mse, 0) / rows.length };
}
function fit(dir, outFile) {
  const pots = loadFitPots(dir), counted = pots.filter(x => x.counted);
  const L = { a: lopo('a', pots), b: lopo('b', pots) }, chosen = L.b.mean < L.a.mean ? 'b' : 'a', values = fitShape(chosen, pots);
  const other = fitShape(chosen === 'a' ? 'b' : 'a', pots);
  // reported, not deciding: each value refitted on 2,000 resamples of the flops (the flops of a pot resampled with one
  // draw for each of the two 5.29 flop sets F and H, as C7 of 5.29), and the bias of each pot before and after
  const nF = 32, rs = { F: pf.resamples(nF, SEED_INFO), H: pf.resamples(nF, SEED_INFO + 1) }, info = {};
  for (const g of Object.keys(values)) {
    const xs = counted.filter(x => groupOf(chosen, x.pot) === g), ds = [];
    for (let b = 0; b < NBOOT && xs.length; b++) {
      const items = xs.map(x => ({ ...x, S: pf.shares(x.Pt, rs[x.Pt.meta.flopSet][b].map(i => x.Pt.complete[i])) }));
      const obj = (d) => { let s = 0; for (const y of items) { const e = roleShares(y.Pt, d); if (!e) return Infinity; s += pf.mseOf(y.Pt, y.S, e); } return s; };
      let best = 0, bv = Infinity; for (let d = -0.3; d <= 0.3 + 1e-9; d += 0.005) { const v = obj(+d.toFixed(3)); if (v < bv) { bv = v; best = +d.toFixed(3); } } ds.push(best);
    }
    const sd = ds.slice().sort((p, q) => p - q); info[g] = sd.length ? [sd[Math.floor(0.025 * sd.length)], sd[Math.ceil(0.975 * sd.length) - 1]] : null;
  }
  const potRows = pots.map(x => { const d = values[groupOf(chosen, x.pot)].d, e = roleShares(x.Pt, d); return { p: x.pot.p, chart: x.Pt.meta.chart, text: x.pot.text, role: x.pot.role, depth: x.pot.S, counted: x.counted, convergence: x.conv, d, biasBefore: pf.biasOf(x.Pt, x.S, x.Pt.est0), biasAfter: e ? pf.biasOf(x.Pt, x.S, e) : null, mseBefore: pf.mseOf(x.Pt, x.S, x.Pt.est0), mseAfter: e ? pf.mseOf(x.Pt, x.S, e) : null }; });
  // the budget statement (plan part3_threeway.budgetStatement): the same leave-one-pot-out on the 50M values, and the
  // flop count (the first 16 flops of each pot against all 32): reported, not deciding
  const half = pots.map(x => ({ ...x, S: x.Shalf })), L50 = { a: lopo('a', half), b: lopo('b', half) };
  const first16 = pots.map(x => ({ ...x, S: pf.shares(x.Pt, x.Pt.complete.slice(0, 16)) }));
  const out = { release: '5.32', plan: 'plan-5.32.json part3_threeway', model: MODEL, data: '5.29 PC results (8 pots, 32 flops each, 100M deals, the first seat to act)', counted: counted.map(x => x.pot.p),
    lopo: { a: L.a, b: L.b, rule: 'shape b only if LOPO(b) < LOPO(a) strictly', chosen }, shape: chosen, values: Object.fromEntries(Object.entries(values).map(([g, v]) => [g, v.d])), fitDetail: values, otherShape: other, informationIntervals95: info, pots: potRows,
    budget: { lopoAt50M: { a: L50.a.mean, b: L50.b.mean }, lopoAt100M: { a: L.a.mean, b: L.b.mean }, valuesAt50M: Object.fromEntries(Object.entries(fitShape(chosen, half)).map(([g, v]) => [g, v.d])), valuesOnFirst16Flops: Object.fromEntries(Object.entries(fitShape(chosen, first16)).map(([g, v]) => [g, v.d])) } };
  WP(outFile, out);
  const f2 = (x) => (x == null ? '-' : (100 * x).toFixed(2));
  console.log('LOPO (mean per-class MSE x 1e4 of the left-out pot): shape a ' + (L.a.mean * 1e4).toFixed(3) + ', shape b ' + (L.b.mean * 1e4).toFixed(3) + ' -> shape ' + chosen);
  console.log('values (points of the pot taken from the role seat): ' + Object.entries(values).map(([g, v]) => g + ' ' + f2(v.d) + (v.atBoundary ? ' (AT THE BOUNDARY)' : '') + ' [' + (info[g] || []).map(f2).join(', ') + ']').join(', '));
  for (const r of potRows) console.log('  pot ' + r.p + ' ' + r.chart + ', ' + r.text + ' (' + r.role + '): bias ' + f2(r.biasBefore) + ' -> ' + f2(r.biasAfter) + ', MSE x 1e4 ' + (r.mseBefore * 1e4).toFixed(2) + ' -> ' + (r.mseAfter * 1e4).toFixed(2));
  return out;
}

// ---------------- the test pots and flops (plan part3_threeway.testPots) ----------------
function pickPots(outFile) {
  const used = new Set(pf.POTS.map(p => p.n + ':' + p.S + ':' + p.key).concat([POT_526.n + ':' + POT_526.S + ':' + POT_526.key])), out = [], candidates = {};
  for (const [n, S] of pf.CHARTS) {
    const m = pf.chart(n, S), rows = [];
    P19.visit(m, (nd, reach, mass) => { const r = roleOf(nd, n); if (r) rows.push({ role: r, key: P19.voluntary(nd.line), text: nd.line.filter(e => e.kind !== 0).map(e => m.positions[e.x] + ' ' + e.label).join(', '), mass }); });
    for (const role of ['SB', 'BB']) {
      const c = rows.filter(r => r.role === role).sort((a, b) => b.mass - a.mass || (a.key < b.key ? -1 : 1));
      candidates[n + '-max ' + S + ' bb ' + role] = c.slice(0, 6).map(r => ({ key: r.key, text: r.text, mass: r.mass, excluded: used.has(n + ':' + S + ':' + r.key) }));
      const pick = c.find(r => !used.has(n + ':' + S + ':' + r.key));
      if (!pick) throw new Error('no ' + role + ' pot left in ' + n + '-max ' + S + ' bb');
      out.push({ p: out.length + 1, n, S, role, caller: role === 'SB' ? 'SB' : 'in position', key: pick.key, text: pick.text, shareOfDeals: pick.mass });
    }
  }
  const res = { plan: 'plan-5.32.json part3_threeway.testPots', rule: 'per chart and role, the most frequent three-way pot that is not one of the eight 5.29 pots and not the 5.26 pot', pots: out, topCandidates: candidates };
  WP(outFile, res);
  for (const p of out) console.log('pot ' + p.p + ': ' + p.n + '-max ' + p.S + ' bb, ' + p.role + ' role, ' + p.text + ' (' + (100 * p.shareOfDeals).toFixed(3) + '% of deals)');
  return res;
}
function drawFlops(kit529File, outFile) {
  const all = EM.flopsAll(), rnd = pf.mulberry32(SEED_FLOPS), old = new Set(J(kit529File).flops.map(f => f.text));
  const keyed = all.map((f, i) => ({ i, k: Math.pow(rnd(), 1 / f.w) })).sort((x, y) => y.k - x.k).filter(e => !old.has(all[e.i].cards.map(EM.cardStr).join(''))).slice(0, 32);
  const res = { plan: 'plan-5.32.json part3_threeway.testPots.flops', seed: SEED_FLOPS, method: 'Efraimidis-Spirakis keys u^(1/w), mulberry32, the 32 largest keys outside tools/kit529/flops.json', flops: keyed.map((e, j) => ({ draw: j + 1, set: 'T', cards: all[e.i].cards, text: all[e.i].cards.map(EM.cardStr).join(''), weight: all[e.i].w })) };
  WP(outFile, res);
  console.log('T: ' + res.flops.map(f => f.text).join(' '));
  return res;
}

// ---------------- the test pots on the PC: prep (as tools/pf529.js prep, with the kit's pot list) ----------------
function prep(dir, kitDir, quick) {
  for (const l of ['lib_runouts', 'lib_wide', 'lib_river']) require(path.join(__dirname, '../web', l + '.js'));
  const F = J(path.join(kitDir, 'flops.json')).flops, POTS = J(path.join(kitDir, 'pots.json')).pots;
  for (const pot of POTS) {
    if (quick && pot.p !== 1) continue;
    const m = pf.chart(pot.n, pot.S), { nd, reach, mass } = pf.potAt(m, pot.key), text = nd.line.filter(e => e.kind !== 0).map(e => m.positions[e.x] + ' ' + e.label).join(', ');
    if (text !== pot.text) throw new Error('pot ' + pot.p + ': the chart says "' + text + '", the kit "' + pot.text + '"');
    if (roleOf(nd, pot.n) !== pot.role) throw new Error('pot ' + pot.p + ' is not of role ' + pot.role);
    const order = pf.orderOf(m, nd), est = m.estShare3(nd.id, reach);
    const rng = (p) => { const o = new Float32Array(1326); for (let g = 0; g < 1326; g++) { const v = reach[p][EM.CLS[g]]; o[g] = v >= REACH_MIN ? Math.max(P19.FLOOR, v) : 0; } return o; };
    const flops = F.slice(0, quick ? 1 : 32), d = path.join(dir, 'pot-' + pot.p);
    fs.mkdirSync(d, { recursive: true });
    flops.forEach((f, i) => {
      const cfg = { privateMode: 'sampled', abstraction: 'ranked', traversal: 'external', evaluationDeals: 128, batchDeals: pf.BATCH, actionStreams: 'deal', board: f.text, common: nd.pot - order.reduce((a, p) => a + nd.cb[p], 0), prior: order.map(p => nd.cb[p]),
        stacks: order.map(p => nd.behind[p]), ranges: order.map(rng), streets: { flop: { bets: '33', raises: 'a', maxBets: 2 }, turn: { bets: '75', raises: 'a', maxBets: 2 }, river: { bets: '75', raises: 'a', maxBets: 2 } } };
      fs.writeFileSync(path.join(d, 'spec-' + i + '.json'), JSON.stringify(EM.MultiwayGame(cfg).nativeSpec()));
    });
    const meta = { method: pf.METHOD, plan: 'plan-5.32.json part3_threeway', ...pot, chart: pot.n + '-max ' + pot.S + ' bb (shipped 5.18 library)', pot: nd.pot, kb: nd.kb, mass, order, positions: order.map(p => m.positions[p]), behind: order.map(p => nd.behind[p]),
      first: order[0], firstPosition: m.positions[order[0]], flopSet: 'T', flops: flops.map(f => f.text), reach: Object.fromEntries(order.map(p => [p, Array.from(reach[p])])), estimate: Object.fromEntries(order.map(p => [p, Array.from(est[p])])) };
    if ((pot.role === 'SB') !== (meta.firstPosition === 'SB') || (pot.role === 'BB') !== (meta.firstPosition === 'BB')) throw new Error('pot ' + pot.p + ': the first seat to act is ' + meta.firstPosition + ', not the role seat');
    fs.writeFileSync(path.join(d, 'meta.json'), JSON.stringify(meta));
    console.log('pot ' + pot.p + ': ' + pot.n + '-max ' + pot.S + ' bb, ' + pot.text + ', ' + meta.positions.join(' / ') + ' (postflop order), role seat ' + meta.firstPosition + ', ' + flops.length + ' flops');
  }
}

// ---------------- rule P532: value 0 is the 5.18 estimate, at every three-way pot of the four charts ----------------
function zero(quick, log = console.log) {
  const charts = quick ? [[6, 25]] : pf.CHARTS, res = { pots: 0, seats: 0, numbers: 0, different: 0, rolePots: { SB: 0, BB: 0, none: 0 } };
  for (const [n, S] of charts) {
    const m = pf.chart(n, S);
    P19.visit(m, (nd, reach) => {
      if (nd.type !== 2 || nd.allIn || nd.players.length !== 3) return;
      const est = m.estShare3(nd.id, reach), again = m.estShare3(nd.id, reach), R = pf.orderOf(m, nd)[0], r = roleOf(nd, n);
      const rch = {}; for (const s of nd.players) rch[s] = reach[s];
      const c = corrected(again, rch, R, 0);
      for (const s of nd.players) { res.seats++; for (let h = 0; h < NC; h++) { res.numbers++; if (!Object.is(c.shares[s][h], est[s][h])) res.different++; } }
      res.pots++; res.rolePots[r || 'none']++;
    });
  }
  res.pass = res.pots > 0 && res.different === 0;
  if (log) log('P532: value 0 at ' + res.pots + ' three-way pots (' + res.rolePots.SB + ' of role SB, ' + res.rolePots.BB + ' of role BB, ' + res.rolePots.none + ' without a role) of ' + charts.length + ' chart(s): ' + res.numbers + ' shares, ' + res.different + ' different from the 5.18 estimate  ' + (res.pass ? 'PASS' : 'FAIL'));
  return res;
}

// ---------------- rule H532 (plan part3_threeway.H532) ----------------
function report(dir, kitDir, quick, log = console.log) {
  const POTS = J(path.join(kitDir, 'pots.json')).pots, FIT = J(path.join(kitDir, 'fit.json')), shape = FIT.shape, vals = FIT.values;
  const valueOf = (pot) => vals[shape === 'a' ? pot.role : pot.role + ',' + pot.S];
  const pots = POTS.map(pot => ({ pot, Pt: pf.loadPot(dir, pot) })).filter(x => x.Pt && x.Pt.complete.length);
  const out = { release: '5.32', plan: 'plan-5.32.json part3_threeway.H532', model: MODEL, shape, values: vals, quick: !!quick, pots: [] };
  const f2 = (x) => (x == null ? '-' : (100 * x).toFixed(2));
  for (const { pot, Pt } of pots) {
    const S = pf.shares(Pt, Pt.complete), conv = convergence(Pt), d = valueOf(pot), e1 = roleShares(Pt, d);
    out.pots.push({ p: pot.p, chart: Pt.meta.chart, text: pot.text, role: pot.role, depth: pot.S, roleSeat: Pt.meta.firstPosition, flops: Pt.complete.length, flopsPlanned: Pt.meta.flops.length, d,
      convergence: { halfVsFull: conv, counted: conv != null && conv < CONVERGED && Pt.complete.length === 32 },
      biasBefore: pf.biasOf(Pt, S, Pt.est0), biasAfter: e1 ? pf.biasOf(Pt, S, e1) : null, mseBefore: pf.mseOf(Pt, S, Pt.est0), mseAfter: e1 ? pf.mseOf(Pt, S, e1) : null,
      D: e1 ? pf.mseOf(Pt, S, Pt.est0) - pf.mseOf(Pt, S, e1) : null });
  }
  const counted = out.pots.filter(r => r.convergence.counted && r.D != null), ix = (p) => pots.find(x => x.pot.p === p);
  out.counted = counted.map(r => r.p);
  out.P532 = zero(quick, log);
  // and the chart at value 0: the 5.18 chart solved as tools/gen_deep.js is the shipped data string (5.29 P29, unchanged)
  out.P532.P29 = pf.p29(log, quick ? [[6, 25]] : pf.CHARTS); out.P532.sharesPass = out.P532.pass; out.P532.pass = out.P532.sharesPass && out.P532.P29.c.pass;
  if (quick || out.pots.length < 8 || out.pots.some(r => r.flopsPlanned !== 32) || counted.length < 7) {
    out.H532 = { verdict: 'NO VERDICT: ' + (quick ? 'a quick trial' : out.pots.length < 8 ? out.pots.length + ' of 8 pots have values' : out.pots.some(r => r.flopsPlanned !== 32) ? 'not the plan\'s 32 flops a pot' : 'only ' + counted.length + ' of 8 pots converged (at least 7 needed)') };
  } else {
    const pooled = counted.reduce((a, r) => a + r.D, 0) / counted.length, rs = pf.resamples(32, SEED_H532), boot = [];
    for (const r of rs) { let s = 0; for (const c of counted) { const x = ix(c.p), Sb = pf.shares(x.Pt, r.map(i => x.Pt.complete[i])), e1 = roleShares(x.Pt, c.d); s += pf.mseOf(x.Pt, Sb, x.Pt.est0) - pf.mseOf(x.Pt, Sb, e1); } boot.push(s / counted.length); }
    const s = boot.slice().sort((a, b) => a - b), ci = [s[Math.floor(0.025 * NBOOT)], s[Math.ceil(0.975 * NBOOT) - 1]];
    const byRole = {}; for (const role of ['SB', 'BB']) { const l = counted.filter(r => r.role === role); byRole[role] = { pots: l.map(r => r.p), meanD: l.length ? l.reduce((a, r) => a + r.D, 0) / l.length : null }; }
    const c1 = ci[0] > 0, c2 = Object.values(byRole).every(r => r.meanD == null || r.meanD >= 0), pass = c1 && c2;
    out.H532 = { pooledD: pooled, ci95: ci, bootstrap: { resamples: NBOOT, seed: SEED_H532, over: 'the 32 flops, the same resample for every pot' }, byRole, condition1_lowerBoundAbove0: c1, condition2_noRoleWorse: c2, verdict: pass ? 'PASS' : 'FAIL' };
  }
  log('H532: ' + out.H532.verdict + (out.H532.pooledD != null ? '; pooled D ' + (out.H532.pooledD * 1e4).toFixed(3) + ' x 1e-4 [' + out.H532.ci95.map(x => (x * 1e4).toFixed(3)).join(', ') + ']' : ''));
  for (const r of out.pots) log('  pot ' + r.p + ' ' + r.chart + ', ' + r.text + ' (' + r.role + ' role, d ' + f2(r.d) + '): bias ' + f2(r.biasBefore) + ' -> ' + f2(r.biasAfter) + ' points, MSE x 1e4 ' + (r.mseBefore * 1e4).toFixed(2) + ' -> ' + (r.mseAfter == null ? '-' : (r.mseAfter * 1e4).toFixed(2)) + ', ' + r.flops + ' of ' + r.flopsPlanned + ' flops, half vs full ' + f2(r.convergence.halfVsFull) + (r.convergence.counted ? '' : ' (NOT counted)'));
  WP(path.join(dir, 'threeway-report-5.32.json'), out);
  const L = ['EightMax 5.32 three-way test (model ' + MODEL + ', shape ' + shape + ', values ' + Object.entries(vals).map(([g, v]) => g + ' ' + f2(v)).join(', ') + ' points)' + (quick ? ': QUICK TRIAL, not a result' : ''), '',
    'Per-class pot share of the role seat (the first to act after the flop), solved against the 5.18 estimate and against ' + MODEL + ':'];
  for (const r of out.pots) L.push('  pot ' + r.p + ' ' + r.chart + ', ' + r.text + ': bias ' + f2(r.biasBefore) + ' -> ' + f2(r.biasAfter) + ' points; MSE x 1e4 ' + (r.mseBefore * 1e4).toFixed(2) + ' -> ' + (r.mseAfter == null ? '-' : (r.mseAfter * 1e4).toFixed(2)) + '; ' + r.flops + ' of ' + r.flopsPlanned + ' flops' + (r.convergence.counted ? '' : ' (not counted)'));
  L.push('', 'P532 (value 0 is the 5.18 estimate): ' + (out.P532.pass ? 'PASS' : 'FAIL'), 'H532: ' + out.H532.verdict + (out.H532.pooledD != null ? ' (pooled D ' + (out.H532.pooledD * 1e4).toFixed(3) + ' x 1e-4, 95% [' + out.H532.ci95.map(x => (x * 1e4).toFixed(3)).join(', ') + ']; SB role ' + (out.H532.byRole.SB.meanD * 1e4).toFixed(3) + ', BB role ' + (out.H532.byRole.BB.meanD * 1e4).toFixed(3) + ')' : ''), '', 'Library 5.18 stays first in 5.32 whatever this says.');
  fs.writeFileSync(path.join(dir, 'summary.txt'), L.join('\n') + '\n');
  return out;
}

module.exports = { MODEL, roleOf, corrected, roleShares, rangeMean, fit, lopo, fitShape, pickPots, drawFlops, prep, zero, report, POT_526 };
if (require.main === module) {
  const [cmd, a, b, c] = process.argv.slice(2);
  if (cmd === 'fit') fit(a, b);
  else if (cmd === 'pots') pickPots(a);
  else if (cmd === 'flops') drawFlops(a, b);
  else if (cmd === 'zero') { const r = zero(a === 'quick'); if (!r.pass) process.exit(1); }
  else if (cmd === 'report') report(a, b, c === 'quick');
  else { console.error('usage: node pf532t.js fit|pots|flops|zero|report ... (see the head of this file)'); process.exit(2); }
}
