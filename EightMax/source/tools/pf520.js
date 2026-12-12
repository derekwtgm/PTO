// EightMax 5.20 (cash games), design section 7 and plan C5: flop solves of one pot of a cash-model chart.
//
//   node pf520.js flopstudy <chart.json> <pot key> <N flops> <out dir> [--jobs J]
//        the pot (e.g. 'BTN Raise 2.5, BB Call'; amounts after the last word may be left out) of a chart written by
//        tools/gen_deep520.js chart (model cash-5.20-v1, any number of seats): the two ranges at the pot, solved on the N
//        flops of EM.flopSubset(N) with the C5 tree (below) and the chart's rake {rate, cap} in the engine cfg. A flop
//        stops at 0.5% of the pot (the solver's general-sum average gain from deviating) or 150 iterations. Per flop:
//        num/den per hand class and seat (as tools/pf519.js), both seats' root values V (average strategy, against the
//        other's range, half-pot convention), E[R] = -(V_oop + V_ip), iterations, exploitability. Writes
//        <out dir>/flopstudy-<n>seats-<S>bb.json; the flops are kept in <out dir>/flops-<n>seats-<S>bb/. Each flop file
//        carries the fingerprint of its job (SHA-256 of everything the solve reads: the engine cfg with the pot, stack,
//        ranges, rake and the C5 tree, the reach that weights the root values, the flop's cards and weight, the stop rule
//        PF520_TOL and PF520_MAXIT); a saved flop is reused only when its fingerprint matches, otherwise it is solved again.
//   node pf520.js growth <out dir> [--seats N]
//        plan C5(b) from the N-seat flop studies in <out dir> (default 6; other seat counts are ignored) at 100 and 200 bb:
//        g_S = E[R] / (rate P), E[R] flop-weighted over the flops (also over the even and the odd positions), and the
//        library's table: g_100, g_200, the interpolation in log S at 150, the extrapolation in log S at 250 (untested),
//        each never below 1 and rounded to 0.1 (the 100 bb value below 100 bb is how web/lib_deep.js reads the table).
//        Refused when two studies are for the same seats and depth, or the 100 and 200 bb studies differ in pot or rake.
//        Writes <out dir>/growth.json.
//   node pf520.js distances <out dir> <chart.json>
//        plan C5(a) at the chart's depth, reach-weighted mean absolute differences over hand classes in points of the
//        flop pot P: a1 realization (solved share / (1 - E[R]/P) against the estimate's share), a2 rake error
//        |rate P g_S - E[R]| / P (g_S fitted by growth on these flops: in-sample), a3 value after rake in the chart's
//        heads-up form ((P share_lev - R_model share01) / P against the solved share, R_model = min(cap, rate P g_S)).
//        Printed beside 5.19's figures (validation/5.19/charts/s25 and s100/heldout-4.json) when present. Writes
//        <out dir>/distances-<n>seats-<S>bb.json.
//   node pf520.js flop <job.json> <out.json>     one flop solve (run by flopstudy)
//
// The C5 tree (also the 'Cash deep' preset of the Postflop tab): on the flop the preflop raiser may bet 33% and the other
// player checks or responds (when the raiser is out of position and checks, the caller may bet 33%); on the turn and
// river either player may bet 75% (no bet by the player out of position into the last street's bettor); every raise 3x;
// a re-raise is all-in; maxBets 3; forceAllin 0.2; iso 1.
// The heads-up solver rakes (lib_postflop.js engineCfg forwards cfg.rake): a raked job whose engine did not rake fails.
// Every result says whether its engine raked ("raked"); growth refuses unraked studies unless PF520_UNRAKED=1 (tests).
// Environment: PF520_MAXIT (iterations per flop at most, default 150), PF520_TOL (percent of the pot, default 0.5).
'use strict';
process.env.EXTRA_LIBS = 'lib_wasm.js,lib_postflop.js,lib_flops.js,lib_deep.js,lib_deeplib.js,lib_deeplib6.js';
const EM = require('./loadlib.js');
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
const pf = require('./pf519.js');
const NC = 169, MODEL = 'cash-5.20-v1';
const FLOP_TOL = +process.env.PF520_TOL || 0.5, FLOP_MAXIT = +process.env.PF520_MAXIT || 150;
const pi = EM.initPushFoldTables().pi;
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), W = (f, o) => fs.writeFileSync(f, JSON.stringify(o));
const C5 = { maxBets: 3, reraise: 'allin', forceAllin: 0.2, iso: 1,
  s: [{ r: '33', c: '', cIP: '33', rR: '3x', cR: '3x' }, { r: '75', c: '75', rR: '3x', cR: '3x', donk: '' }, { r: '75', c: '75', rR: '3x', cR: '3x', donk: '' }] };
// the size boxes of a tree for the preflop raiser 'ip', 'oop' or 'limp' (as treeSizes in web/app.js)
function c5Sizes(raiser) {
  const bet = [], raise = [], donk = ['', '', ''];
  C5.s.forEach((x, s) => {
    let ob, ib, orr, ir;
    if (raiser === 'oop') { ob = x.r; ib = s === 0 ? (x.cIP != null ? x.cIP : x.r) : x.c; orr = x.rR; ir = x.cR; }
    else if (raiser === 'limp') { ob = x.r; ib = x.r; orr = x.cR; ir = x.cR; }
    else { ob = x.c; ib = x.r; orr = x.cR; ir = x.rR; }
    bet.push([ob, ib]); raise.push([orr, ir]);
    if (s) donk[s] = x.donk != null ? x.donk : ob;
  });
  return { bet, raise, donk };
}
const potText = (m, nd) => nd.line.filter(e => e.kind !== 0).map(e => m.positions[e.x] + ' ' + e.label).join(', ');
// a pot key matches a pot's text exactly, or part by part where a part of the key may leave out the amount after its last word
const keyMatches = (key, text) => { const a = key.split(',').map(s => s.trim()), b = text.split(', '); return a.length === b.length && a.every((x, i) => x === b[i] || b[i].startsWith(x + ' ')); };

function loadChart(file) {
  const j = J(file);
  if (!j.cfg || j.cfg.model !== MODEL || typeof j.pack !== 'string') throw new Error(file + ' is not a chart of model ' + MODEL + ' (tools/gen_deep520.js chart --out)');
  const m = EM.DeepTree(j.cfg); m.load(j.pack); m.evaluate();
  return { j, m };
}
function findPot(m, key) {
  const hits = [];
  for (const nd of m.nodes) if (nd.type === 2 && nd.players.length === 2 && !nd.allIn && keyMatches(key, potText(m, nd))) hits.push(nd);
  if (hits.length !== 1) throw new Error('"' + key + '" names ' + hits.length + ' heads-up pots without an all-in in this chart' + (hits.length ? ': ' + hits.map(nd => potText(m, nd)).join(' | ') : ''));
  return hits[0];
}
const studyName = (j) => j.n + 'seats-' + j.stack + 'bb';

// ---------------- one flop ----------------
// the cfg of a flop solve (the app's spot form; the engine's default core)
function flopCfg(job) {
  const ref = job.ref;
  const rng = (p) => { const s = ref.seats[p], o = new Float32Array(1326); for (let g = 0; g < 1326; g++) { const c = EM.CLS[g]; o[g] = s.cand[c] ? Math.max(pf.FLOOR, s.reach[c]) : 0; } return o; };
  const cfg = { board: job.cards, pot: ref.pot, stack: ref.stack, maxBets: C5.maxBets, reraise: C5.reraise, forceAllin: C5.forceAllin, ranges: [rng(ref.oop), rng(ref.ip)], sizes: c5Sizes(ref.raiser), iso: C5.iso };
  if (job.rake) cfg.rake = job.rake;
  return cfg;
}
// the fingerprint of a flop job: SHA-256 of everything the solve and its root values read
function fingerprint(job) {
  const ref = job.ref, cfg = flopCfg(job);
  return crypto.createHash('sha256').update(JSON.stringify({ tool: 'pf520 flop', key: ref.key, cfg: { ...cfg, ranges: cfg.ranges.map(r => Array.from(r)) }, engine: 'default',
    tree: C5, values: { oop: ref.oop, ip: ref.ip, reach: [ref.seats[ref.oop].reach, ref.seats[ref.ip].reach] }, cards: job.cards, w: job.w, stop: { pctPot: FLOP_TOL, maxIterations: FLOP_MAXIT } })).digest('hex');
}
function flopJob(job) {
  const t0 = Date.now(), ref = job.ref, seats = [ref.oop, ref.ip], fp = fingerprint(job);
  if (job.fingerprint && job.fingerprint !== fp) throw new Error('the job ' + job.id + ' has another fingerprint here (PF520_TOL or PF520_MAXIT differ?)');
  const g = EM.PostflopGame(EM.postflopEngineCfg(flopCfg(job)));
  let e = null;
  while (g.iterations < FLOP_MAXIT) { g.iterate(10); e = g.exploitability(); if (e.pct <= FLOP_TOL) break; }
  if (job.rake && !e.raked) throw new Error('the heads-up solver did not rake the flop ' + job.cards.map(EM.cardStr).join('') + ' (lib_postflop.js engineCfg must forward cfg.rake)');
  const res = { key: ref.key, fingerprint: fp, cards: job.cards, w: job.w, iterations: g.iterations, exploitabilityPctPot: e.pct, raked: !!e.raked, engine: g.engine, hands: [g.combos[0].length, g.combos[1].length], num: {}, den: {}, V: {} };
  for (let p = 0; p < 2; p++) {
    const me = seats[p], op = seats[1 - p], G = g.combos[p], GO = g.combos[1 - p], reach = ref.seats[op].reach, rme = ref.seats[me].reach;
    const ro = new Float64Array(GO.length), cs = new Float64Array(52); let tot = 0;
    for (let i = 0; i < GO.length; i++) { const v = reach[EM.CLS[GO[i]]]; ro[i] = v; tot += v; cs[EM.C1[GO[i]]] += v; cs[EM.C2[GO[i]]] += v; }
    const own = new Map(); GO.forEach((gi, i) => own.set(gi, ro[i]));
    const out = g.evalRoot(p, ro, new Float64Array(G.length)), num = new Float64Array(NC), den = new Float64Array(NC);
    for (let i = 0; i < G.length; i++) { const gi = G[i], c = EM.CLS[gi]; num[c] += out[i]; den[c] += tot - cs[EM.C1[gi]] - cs[EM.C2[gi]] + (own.get(gi) || 0); }
    // the seat's root value: its hands weighted by its reach against the other's range (chips, half-pot convention)
    let vn = 0, vd = 0; for (let h = 0; h < NC; h++) { vn += rme[h] * num[h]; vd += rme[h] * den[h]; }
    res.num[me] = Array.from(num); res.den[me] = Array.from(den); res.V[me] = vd > 0 ? vn / vd : 0;
  }
  res.ER = -(res.V[ref.oop] + res.V[ref.ip]);
  res.seconds = (Date.now() - t0) / 1000;
  return res;
}

function runPool(jobs, dir, N) {
  // a saved flop is reused only when it was solved for this job (its fingerprint) and raked when the job is raked
  const saved = (j) => { const f = path.join(dir, j.id + '.json'); if (!fs.existsSync(f)) return null; let r = null; try { r = J(f); } catch (e) { return 'unreadable'; } return r.fingerprint === j.fingerprint && (!j.rake || r.raked === true) ? 'same' : 'other'; };
  const todo = [];
  let reused = 0;
  for (const j of jobs) { const st = saved(j); if (st === 'same') reused++; else { todo.push(j); if (st) console.log('  ' + j.id + '.json is not a solve of this job (' + (st === 'other' ? 'another fingerprint' : 'unreadable') + '): solved again'); } }
  if (reused) console.log('  ' + reused + ' of ' + jobs.length + ' flops reused (same fingerprint)');
  fs.mkdirSync(dir, { recursive: true });
  return new Promise((resolve, reject) => {
    let running = 0, k = 0, failed = null;
    const next = () => {
      if (failed) { if (!running) reject(failed); return; }
      if (k >= todo.length) { if (!running) resolve(jobs.map(j => J(path.join(dir, j.id + '.json')))); return; }
      while (running < N && k < todo.length) {
        const j = todo[k++], jf = path.join(dir, j.id + '.job'), of = path.join(dir, j.id + '.json');
        W(jf, j); running++;
        cp.execFile(process.execPath, [__filename, 'flop', jf, of + '.tmp'], { maxBuffer: 1 << 24 }, (err, so, se) => {
          running--;
          if (err) failed = new Error('flop solve ' + j.id + ' failed: ' + (se || err.message));
          else if (J(of + '.tmp').fingerprint !== j.fingerprint) failed = new Error('flop solve ' + j.id + ' wrote another fingerprint');
          else { fs.renameSync(of + '.tmp', of); fs.unlinkSync(jf); const r = J(of); console.log('  ' + j.id + ' ' + r.cards.map(EM.cardStr).join('') + ' ' + r.hands.join('x') + ' hands, ' + r.iterations + ' it, ' + r.exploitabilityPctPot.toFixed(3) + '% pot, E[R] ' + r.ER.toFixed(4) + ' bb' + (r.raked ? '' : ' (unraked engine)') + ', ' + r.seconds.toFixed(0) + ' s'); }
          next();
        });
      }
    };
    next();
  });
}

async function flopStudy(chartFile, key, N, outDir, jobs) {
  const { j, m } = loadChart(chartFile), nd = findPot(m, key), text = potText(m, nd);
  const ref = pf.references(m, [{ key: nd.key, text }])[nd.key];
  // the estimate's [0, 1] share at the same ranges (a3 of C5(a)); the pot-share estimate is ref.seats[p].est
  const rr = Array.from({ length: m.n }, (_, p) => (ref.seats[p] ? Float64Array.from(ref.seats[p].reach) : null)), e01 = m.estShare(nd.id, rr, true), elev = m.estShare(nd.id, rr);
  for (const p of [ref.oop, ref.ip]) {
    ref.seats[p].est01 = Array.from(e01[p], v => (Number.isFinite(v) ? v : null));
    if (ref.seats[p].est.some((v, h) => v !== (Number.isFinite(elev[p][h]) ? elev[p][h] : null))) throw new Error('estimate shares disagree');
  }
  const rake = m.rake || null, flops = EM.flopSubset(N).map(f => ({ cards: f.cards, w: f.w })), name = studyName(j);
  const list = flops.map((f, i) => ({ id: 'f' + String(i).padStart(3, '0'), ref, cards: f.cards, w: f.w, ...(rake ? { rake } : {}) }));
  for (const x of list) x.fingerprint = fingerprint(x);
  fs.mkdirSync(outDir, { recursive: true });
  console.log(name + ', ' + text + ': pot ' + ref.pot.toFixed(2) + ' bb, stack ' + ref.stack.toFixed(2) + ' bb, raiser ' + ref.raiser + ', rake ' + JSON.stringify(rake) + ', ' + N + ' flops');
  const res = await runPool(list, path.join(outDir, 'flops-' + name), jobs);
  const wsum = res.reduce((a, r) => a + r.w, 0), ER = res.reduce((a, r) => a + r.w * r.ER, 0) / wsum;
  const out = { release: '5.20', model: MODEL, chart: path.basename(chartFile), n: j.n, stack: j.stack, cfg: j.cfg, chartIterations: j.iterations, chartExploitabilityPacked: j.exploitabilityPacked,
    pot: text, key: nd.key, potBB: ref.pot, stackBB: ref.stack, raiser: ref.raiser, rake, growthInChart: m.growth, tree: C5, stop: { pctPot: FLOP_TOL, maxIterations: FLOP_MAXIT },
    raked: res.every(r => r.raked), flops: N, ER, ref,
    solves: res.map((r, i) => ({ i, cards: r.cards.map(EM.cardStr).join(''), w: r.w, iterations: r.iterations, exploitabilityPctPot: r.exploitabilityPctPot, stoppedAtMax: r.iterations >= FLOP_MAXIT && r.exploitabilityPctPot > FLOP_TOL, raked: r.raked, engine: r.engine, hands: r.hands, V: r.V, ER: r.ER, seconds: r.seconds, fingerprint: r.fingerprint })),
    results: res.map(r => ({ cards: r.cards, w: r.w, num: r.num, den: r.den, V: r.V, ER: r.ER })) };
  out.stoppedAtMax = out.solves.filter(s => s.stoppedAtMax).map(s => s.cards);
  W(path.join(outDir, 'flopstudy-' + name + '.json'), out);
  console.log(name + ': E[R] ' + ER.toFixed(4) + ' bb (flop-weighted), ' + out.stoppedAtMax.length + ' of ' + N + ' flops stopped at ' + FLOP_MAXIT + ' iterations above ' + FLOP_TOL + '%' + (out.stoppedAtMax.length ? ': ' + out.stoppedAtMax.join(' ') : '') + (out.raked ? '' : '  (UNRAKED ENGINE: E[R] is not the rake)'));
  return out;
}

// ---------------- C5(b): the growth factor ----------------
const studies = (dir) => fs.readdirSync(dir).filter(f => /^flopstudy-.*\.json$/.test(f)).sort().map(f => J(path.join(dir, f)));
function growthOfStudy(s) {
  const part = (keep) => { const r = s.solves.filter((x, i) => keep(i)); const w = r.reduce((a, x) => a + x.w, 0); const ER = r.reduce((a, x) => a + x.w * x.ER, 0) / w; return { ER, g: ER / (s.rake.rate * s.potBB), flops: r.length }; };
  return { n: s.n, stack: s.stack, pot: s.pot, potBB: s.potBB, rake: s.rake, raked: s.raked, ...part(() => true), even: part(i => i % 2 === 0), odd: part(i => i % 2 === 1) };
}
function growth(dir, seats) {
  // the studies by seats and depth; only those of the given seat count are used
  const byKey = {};
  for (const s of studies(dir)) { const k = studyName(s); if (byKey[k]) throw new Error('two flop studies for ' + s.n + ' seats at ' + s.stack + ' bb in ' + dir); byKey[k] = s; }
  const all = Object.values(byKey).filter(s => s.n === seats), ignored = Object.values(byKey).filter(s => s.n !== seats).map(studyName);
  for (const s of all) if (!s.rake) throw new Error('flopstudy-' + studyName(s) + ' is unraked: the growth factor needs a raked chart');
  const unraked = all.filter(s => !s.raked);
  if (unraked.length && process.env.PF520_UNRAKED !== '1') throw new Error('the engine did not rake in ' + unraked.map(studyName).join(', ') + ': no growth factor (PF520_UNRAKED=1 for tests)');
  const measured = {}; for (const s of all) measured[s.stack] = growthOfStudy(s);
  if (!measured[100] || !measured[200]) throw new Error('growth needs the ' + seats + '-seat flop studies at 100 and 200 bb (found ' + (Object.keys(measured).map(S => S + ' bb').join(', ') || 'none') + (ignored.length ? '; other seat counts ignored: ' + ignored.join(', ') : '') + ')');
  for (const k of ['pot', 'rake']) if (JSON.stringify(measured[100][k]) !== JSON.stringify(measured[200][k])) throw new Error('the ' + seats + '-seat flop studies at 100 and 200 bb have different ' + k + 's: ' + JSON.stringify(measured[100][k]) + ' and ' + JSON.stringify(measured[200][k]));
  const g100 = measured[100].g, g200 = measured[200].g, logS = (S) => g100 + (g200 - g100) * Math.log(S / 100) / Math.log(200 / 100);
  const r1 = (x) => Math.max(1, Math.round(x * 10) / 10);
  const table = { 100: r1(g100), 150: r1(logS(150)), 200: r1(g200), 250: r1(logS(250)) };
  const out = { release: '5.20', model: MODEL, rule: 'plan C5(b): g_S = E[R] / (rate P), E[R] = -(V_oop + V_ip) flop-weighted; 150 interpolated and 250 extrapolated in log S; never below 1; rounded to 0.1',
    seats, ignored, measured, unrounded: { 100: g100, 150: logS(150), 200: g200, 250: logS(250) }, table, untested: [250], raked: unraked.length === 0 };
  W(path.join(dir, 'growth.json'), out);
  for (const s of Object.values(measured)) console.log(s.n + ' seats ' + s.stack + ' bb, ' + s.pot + ': E[R] ' + s.ER.toFixed(4) + ' bb, g ' + s.g.toFixed(3) + ' (even flops ' + s.even.g.toFixed(3) + ', odd ' + s.odd.g.toFixed(3) + ')' + (s.raked ? '' : '  UNRAKED ENGINE'));
  if (ignored.length) console.log('ignored (not ' + seats + ' seats): ' + ignored.join(', '));
  console.log('growth table: ' + JSON.stringify(table) + ' (' + seats + ' seats; 250 bb extrapolated, untested)');
  return out;
}

// ---------------- C5(a): the estimate against the solves ----------------
function distances(dir, chartFile) {
  const { j } = loadChart(chartFile), name = studyName(j), s = J(path.join(dir, 'flopstudy-' + name + '.json'));
  if (JSON.stringify(s.cfg) !== JSON.stringify(j.cfg) || s.chartExploitabilityPacked !== j.exploitabilityPacked) throw new Error('flopstudy-' + name + ' was made from another chart');
  const gr = fs.existsSync(path.join(dir, 'growth.json')) ? J(path.join(dir, 'growth.json')) : null;
  const fit = gr && gr.seats === s.n && gr.measured[s.stack] ? gr.measured[s.stack] : null;   // fitted on these flops only when the seats match
  if (fit && (fit.pot !== s.pot || JSON.stringify(fit.rake) !== JSON.stringify(s.rake) || fit.ER !== growthOfStudy(s).ER)) throw new Error('growth.json was fitted on other flop studies than flopstudy-' + name + ': run growth again');
  const gS = fit ? fit.g : gr ? EM.deepGrowthAt(gr.table, s.stack) : null;
  if (gS == null) throw new Error('run growth first: ' + path.join(dir, 'growth.json'));
  const ref = s.ref, P = s.potBB, rate = s.rake ? s.rake.rate : 0, cap = s.rake && s.rake.cap != null ? s.rake.cap : Infinity, ER = s.ER;
  const u = pf.shares(ref, s.results), Rm = Math.min(cap, rate * P * gS);
  const mean = (f) => { const a = [ref.oop, ref.ip].map(p => { let num = 0, den = 0; for (let h = 0; h < NC; h++) { const v = f(p, h); if (v == null || !Number.isFinite(v)) continue; const w = pi[h] * ref.seats[p].reach[h]; num += w * v; den += w; } return den > 0 ? num / den : null; }); return (a[0] + a[1]) / 2; };
  const est = (p, h) => ref.seats[p].est[h], e01 = (p, h) => ref.seats[p].est01[h];
  const a1 = mean((p, h) => (u[p][h] == null || est(p, h) == null ? null : Math.abs(u[p][h] / (1 - ER / P) - est(p, h))));
  const a3 = mean((p, h) => (u[p][h] == null || est(p, h) == null || e01(p, h) == null ? null : Math.abs((P * est(p, h) - Rm * e01(p, h)) / P - u[p][h])));
  const wsum = s.solves.reduce((a, x) => a + x.w, 0);
  const a2 = Math.abs(rate * P * gS - ER) / P, a2PerFlop = s.solves.reduce((a, x) => a + x.w * Math.abs(rate * P * gS - x.ER) / P, 0) / wsum;
  const tg = gr ? EM.deepGrowthAt(gr.table, s.stack) : null, a2Table = tg == null ? null : Math.abs(rate * P * tg - ER) / P;
  // 5.19's figures: the estimate's distance from held-out flop solves on the button-versus-big-blind pot
  const old = {}; for (const d of ['s25', 's100']) { const f = path.resolve(__dirname, '../../validation/5.19/charts', d, 'heldout-4.json'); if (fs.existsSync(f)) { const h = J(f).pots.find(p => /^BTN Raise [0-9.]+, BB Call/.test(p.text)); if (h) old[d.slice(1) + ' bb'] = { pot: h.text, estimateAgainstHeldOutFlops: h.errorOfEstimate }; } }
  const out = { release: '5.20', model: MODEL, n: s.n, stack: s.stack, pot: s.pot, potBB: P, rake: s.rake, raked: s.raked, flops: s.flops, ER, gS, gSFrom: fit ? 'fitted on these flops (in-sample)' : 'the growth table' + (gr.seats ? ' (' + gr.seats + ' seats)' : ''), Rmodel: Rm,
    a1, a2, a2PerFlop, a2WithTheLibraryTable: a2Table, a3, unit: 'fraction of the flop pot P (x100: points)', interpret: 'descriptive; differences under 4 points are not interpreted (16 flops)', release519: old };
  W(path.join(dir, 'distances-' + name + '.json'), out);
  const pt = (x) => (x == null ? '-' : (x * 100).toFixed(2));
  console.log(name + ', ' + s.pot + ' (' + s.flops + ' flops' + (s.raked ? '' : ', UNRAKED ENGINE') + '): E[R] ' + ER.toFixed(4) + ' bb, g_S ' + gS.toFixed(3) + ', R_model ' + Rm.toFixed(4) + ' bb');
  console.log('  a1 realization ' + pt(a1) + ' points, a2 rake error ' + pt(a2) + ' (per flop ' + pt(a2PerFlop) + ', with the table ' + pt(a2Table) + '), a3 value after rake ' + pt(a3) + ' points');
  for (const [k, v] of Object.entries(old)) console.log('  5.19, ' + k + ', ' + v.pot + ': the estimate against held-out flop solves ' + pt(v.estimateAgainstHeldOutFlops) + ' points');
  return out;
}

module.exports = { C5, c5Sizes, keyMatches, potText, findPot, loadChart, flopCfg, fingerprint, flopJob, growthOfStudy, FLOP_TOL, FLOP_MAXIT };
if (require.main === module) {
  // the options --jobs J and --seats N, each followed by its value
  const opt = {}, a = [], argv = process.argv.slice(2), cmd = argv[0];
  for (let i = 0; i < argv.length; i++) { if (argv[i] === '--jobs' || argv[i] === '--seats') { if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) { console.error(argv[i] + ' needs a value'); process.exit(2); } opt[argv[i].slice(2)] = argv[++i]; } else a.push(argv[i]); }
  const jobs = opt.jobs != null ? +opt.jobs : 1, seats = opt.seats != null ? +opt.seats : 6;
  if (!(Number.isInteger(jobs) && jobs >= 1) || !(Number.isInteger(seats) && seats >= 2 && seats <= 8)) { console.error('--jobs is a positive whole number and --seats a whole number from 2 to 8'); process.exit(2); }
  const done = (p) => Promise.resolve(p).catch(e => { console.error(e.stack || String(e)); process.exit(1); });
  if (cmd === 'flopstudy' && a.length === 5) done(flopStudy(a[1], a[2], +a[3], a[4], jobs));
  else if (cmd === 'growth' && a.length === 2) done(Promise.resolve().then(() => growth(a[1], seats)));
  else if (cmd === 'distances' && a.length === 3) done(Promise.resolve().then(() => distances(a[1], a[2])));
  else if (cmd === 'flop') W(a[2], flopJob(J(a[1])));
  else { console.error('usage: node pf520.js flopstudy <chart.json> <pot key> <N flops> <out dir> [--jobs J] | growth <out dir> [--seats N] | distances <out dir> <chart.json> (see the head of this file)'); process.exit(2); }
}
