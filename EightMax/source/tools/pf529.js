// EightMax 5.29 (release-5.29/plan-5.29.json, written before any flop of these pots was solved): three-way pots.
//   method three-5.29-v1   the per-hand value of the first seat to act after the flop in eight three-way pots of the
//                          shipped 5.18 charts, by the native multiway engine (as 5.26 item 10), against the estimate
//   model  pf-5.29-3w-v1   the 5.18 model with ONE correction in three-way pots (cfg.first3, web/lib_deep.js)
//
//   node pf529.js draw   <flops.json>                         the 64 flops of the plan (sets F and H)
//   node pf529.js prep   <dir> <flops.json> [quick|one]       the specs of the native engine for every pot and flop
//   node pf529.js run    <dir> <mwcli> [deals] [jobs] [threads] [samples]   the flop solves and the per-hand values
//                                                             (resumable; at most 6 at a time)
//   node pf529.js report <dir> [quick]                        P29, C7, F8, H8, S9 and the SB range change
'use strict';
process.env.EXTRA_LIBS = 'lib_wasm.js,lib_postflop.js,lib_flops.js,lib_deep.js,lib_deeplib.js,lib_deeplib6.js';
const EM = require('./loadlib.js');
const P19 = require('./pf519.js');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const NC = 169, TB = EM.initPushFoldTables(), pi = TB.pi, MT = TB.MT;
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), W = (f, o) => fs.writeFileSync(f, JSON.stringify(o)), WP = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 1));
const MODEL = 'pf-5.29-3w-v1', METHOD = 'three-5.29-v1';
// amendment 1 of the plan (written after the pipeline check of one flop a pot, before any solve of the 32 flops a pot):
// 100,000,000 sampled deals a flop with the half at 50,000,000 (16,000,000 and 8,000,000 before), per-deal action streams
const DEALS = 100000000, BATCH = 32, SAMPLES = 1000, SEED_EV = 5290010, SEED_DRAW = 5290001, SEED_C7 = 5290002, SEED_H8 = 5290003, SEED_LAM = 5290004, NBOOT = 2000;
const LAMBDA_MIN = -3, LAMBDA_MAX = 3, GRID = 0.01;
// plan-5.29.json item7_measure.pots (tests/v529.test.js checks that this is the plan's list)
const POTS = [
  { p: 1, n: 6, S: 25, caller: 'SB', key: '2:Raise 2|4:Call 1.5|5:Call 1', text: 'CO Raise 2, SB Call 1.5, BB Call 1', set: 'fit' },
  { p: 2, n: 6, S: 25, caller: 'in position', key: '0:Raise 2|3:Call 2|5:Call 1', text: 'UTG Raise 2, BTN Call 2, BB Call 1', set: 'held-out' },
  { p: 3, n: 6, S: 40, caller: 'SB', key: '1:Raise 2.2|4:Call 1.7|5:Call 1.2', text: 'HJ Raise 2.2, SB Call 1.7, BB Call 1.2', set: 'held-out' },
  { p: 4, n: 6, S: 40, caller: 'in position', key: '0:Raise 2.2|3:Call 2.2|5:Call 1.2', text: 'UTG Raise 2.2, BTN Call 2.2, BB Call 1.2', set: 'fit' },
  { p: 5, n: 8, S: 25, caller: 'SB', key: '2:Raise 2|6:Call 1.5|7:Call 1', text: 'MP Raise 2, SB Call 1.5, BB Call 1', set: 'held-out' },
  { p: 6, n: 8, S: 25, caller: 'in position', key: '2:Raise 2|5:Call 2|7:Call 1', text: 'MP Raise 2, BTN Call 2, BB Call 1', set: 'fit' },
  { p: 7, n: 8, S: 40, caller: 'SB', key: '3:Raise 2.2|6:Call 1.7|7:Call 1.2', text: 'HJ Raise 2.2, SB Call 1.7, BB Call 1.2', set: 'fit' },
  { p: 8, n: 8, S: 40, caller: 'in position', key: '3:Raise 2.2|5:Call 2.2|7:Call 1.2', text: 'HJ Raise 2.2, BTN Call 2.2, BB Call 1.2', set: 'held-out' }
];
const CHARTS = [[6, 25], [6, 40], [8, 25], [8, 40]];
const flopSetOf = (pot) => (pot.set === 'fit' ? 'F' : 'H');
const potDir = (dir, p) => path.join(dir, 'pot-' + p);

// ---------------- flops ----------------
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function drawFlops() {
  const all = EM.flopsAll(), rnd = mulberry32(SEED_DRAW);
  const keyed = all.map((f, i) => ({ i, k: Math.pow(rnd(), 1 / f.w) })).sort((x, y) => y.k - x.k).slice(0, 64);
  return { plan: 'plan-5.29.json item7_measure.flops', seed: SEED_DRAW, method: 'Efraimidis-Spirakis keys u^(1/w), mulberry32', flops: keyed.map((e, j) => ({ draw: j + 1, set: j < 32 ? 'F' : 'H', cards: all[e.i].cards, text: all[e.i].cards.map(EM.cardStr).join(''), weight: all[e.i].w })) };
}

// ---------------- charts and pots ----------------
const chartCache = new Map();
function chart(n, S) { const k = n + ':' + S; if (!chartCache.has(k)) chartCache.set(k, P19.chart518(S, n)); return chartCache.get(k); }
const textOf = (m, nd) => nd.line.filter(e => e.kind !== 0).map(e => m.positions[e.x] + ' ' + e.label).join(', ');
function potAt(m, key) {
  let found = null;
  P19.visit(m, (nd, reach, mass) => { if (!found && nd.type === 2 && !nd.allIn && P19.voluntary(nd.line) === key) found = { nd, reach: reach.map(r => Float64Array.from(r)), mass }; });
  if (!found) throw new Error('the chart has no pot ' + key);
  return found;
}
const orderOf = (m, nd) => nd.players.slice().sort((a, b) => EM.postflopOrder(a, m.n) - EM.postflopOrder(b, m.n));
function modelTree(n, S, first3) { return EM.DeepTree({ ...(n === 6 ? EM.DEEP_LIB6 : EM.DEEP_LIB).base, stack: S, model: MODEL, first3 }); }
// E_p^lambda: estShare3 of pf-5.29-3w-v1 at first3 = lambda, at the reach of the pot in the shipped chart, for the first seat
const estCache = new Map();
function estimateAt(meta, lambda) {
  const k = meta.p + ':' + lambda; if (estCache.has(k)) return estCache.get(k);
  const m = modelTree(meta.n, meta.S, lambda), nd = m.nodes.find(x => x.type === 2 && !x.allIn && P19.voluntary(x.line) === meta.key);
  if (!nd) throw new Error('model tree without pot ' + meta.key);
  const reach = Array.from({ length: meta.n }, (_, s) => (meta.reach[s] ? Float64Array.from(meta.reach[s]) : null));
  const e = Float64Array.from(m.estShare3(nd.id, reach)[meta.first]);
  if (estCache.size > 20000) estCache.clear();
  estCache.set(k, e); return e;
}

// prep <dir> <flops.json> [quick|one]: quick, pot 1 on one flop (the trial of the launcher); one, every pot on the first
// flop of its set (the pipeline check of the development machine)
function prep(dir, flopsFile, mode) {
  const quick = mode === true || mode === 'quick', one = quick || mode === 'one';
  for (const l of ['lib_runouts', 'lib_wide', 'lib_river']) require(path.join(__dirname, '../web', l + '.js'));
  const F = J(flopsFile).flops;
  for (const pot of POTS) {
    if (quick && pot.p !== 1) continue;
    const m = chart(pot.n, pot.S), { nd, reach, mass } = potAt(m, pot.key);
    if (textOf(m, nd) !== pot.text) throw new Error('pot ' + pot.p + ': the chart says "' + textOf(m, nd) + '", the plan "' + pot.text + '"');
    if (nd.players.length !== 3) throw new Error('pot ' + pot.p + ' is not three-way');
    const order = orderOf(m, nd), est = m.estShare3(nd.id, reach);
    const rng = (p) => { const o = new Float32Array(1326); for (let g = 0; g < 1326; g++) { const v = reach[p][EM.CLS[g]]; o[g] = v >= P19.REACH_MIN ? Math.max(P19.FLOOR, v) : 0; } return o; };
    const flops = F.filter(f => f.set === flopSetOf(pot)).slice(0, one ? 1 : 32), d = potDir(dir, pot.p);
    fs.mkdirSync(d, { recursive: true });
    flops.forEach((f, i) => {
      const cfg = { privateMode: 'sampled', abstraction: 'ranked', traversal: 'external', evaluationDeals: 128, batchDeals: BATCH, actionStreams: 'deal', board: f.text, common: nd.pot - order.reduce((a, p) => a + nd.cb[p], 0), prior: order.map(p => nd.cb[p]),
        stacks: order.map(p => nd.behind[p]), ranges: order.map(rng), streets: { flop: { bets: '33', raises: 'a', maxBets: 2 }, turn: { bets: '75', raises: 'a', maxBets: 2 }, river: { bets: '75', raises: 'a', maxBets: 2 } } };
      W(path.join(d, 'spec-' + i + '.json'), EM.MultiwayGame(cfg).nativeSpec());
    });
    const meta = { method: METHOD, plan: 'plan-5.29.json', ...pot, chart: pot.n + '-max ' + pot.S + ' bb (shipped 5.18 library)', pot: nd.pot, kb: nd.kb, mass, order, positions: order.map(p => m.positions[p]), behind: order.map(p => nd.behind[p]),
      first: order[0], firstPosition: m.positions[order[0]], flopSet: flopSetOf(pot), flops: flops.map(f => f.text), reach: Object.fromEntries(order.map(p => [p, Array.from(reach[p])])), estimate: Object.fromEntries(order.map(p => [p, Array.from(est[p])])) };
    W(path.join(d, 'meta.json'), meta);
    console.log('pot ' + pot.p + ' (' + pot.set + '): ' + pot.n + '-max ' + pot.S + ' bb, ' + pot.text + ', ' + meta.positions.join(' / ') + ' (postflop order), first to act ' + meta.firstPosition + ', ' + flops.length + ' flops of set ' + meta.flopSet);
  }
}

// ---------------- the solves ----------------
function mwRun(mw, args) {
  return new Promise((res, rej) => cp.execFile(mw, args.map(String), { maxBuffer: 1 << 28, env: { ...process.env, EIGHTMAX_THREAD_CHOICE: 'fixed' } }, (e, so, se) => (e ? rej(new Error('mwcli ' + args.join(' ') + ': ' + (se || e.message))) : res(so))));
}
async function oneFlop(dir, mw, p, f, o) {
  const d = potDir(dir, p), spec = path.join(d, 'spec-' + f + '.json'), half = Math.round(o.deals / BATCH / 2), mem = String(+process.env.PF529_MIB || 2048);
  const st1 = path.join(d, 'state-' + f + '-half'), st2 = path.join(d, 'state-' + f + '-full'), evOf = (tag) => path.join(d, 'ev-' + f + '-' + tag + '.json');
  const done = () => fs.existsSync(evOf('half')) && fs.existsSync(evOf('full'));
  if (done()) { for (const s of [st1, st2]) { fs.rmSync(s, { force: true }); fs.rmSync(s + '.done', { force: true }); } return null; }
  const t0 = Date.now(), secs = {};
  const train = async (out, from) => {
    if (fs.existsSync(out + '.done')) return;
    const t = Date.now(), so = await mwRun(mw, [spec, half, o.threads, out, mem, ...(from ? [from] : [])]), info = JSON.parse(so);
    if (info.limitReached) throw new Error('pot ' + p + ' flop ' + f + ': the table budget of ' + mem + ' MiB was reached (set PF529_MIB higher)');
    fs.writeFileSync(out + '.done', JSON.stringify({ seconds: (Date.now() - t) / 1000, rows: info.rows, tableMiB: info.tableMiB, processPeakRssMiB: info.processPeakRssMiB, trainingDeals: info.trainingDeals }));
  };
  await train(st1); await train(st2, st1);
  const nH = J(spec).hands[0].length;
  for (const [tag, st] of [['half', st1], ['full', st2]]) {
    if (fs.existsSync(evOf(tag))) continue;
    const hands = [], t = Date.now();
    for (let k = 0; k < nH; k += 64) {
      const rq = path.join(d, 'req-' + f + '-' + tag + '.json');
      W(rq, { path: [], hands: Array.from({ length: Math.min(64, nH - k) }, (_, j) => k + j), method: 'sampled', samples: o.samples, seed: SEED_EV + 1000 * p + f, threads: o.threads, timeLimitMs: 3600000 });
      const r = JSON.parse(await mwRun(mw, ['--ev', spec, st, rq, mem]));
      if (r.status !== 'completed') throw new Error('pot ' + p + ' flop ' + f + ': the evaluation did not complete (' + r.status + ')');
      for (const h of r.hands) hands.push({ cards: h.cards, mixed: h.mixed, stdErr: h.mixedStdErr });
    }
    secs[tag] = (Date.now() - t) / 1000;
    const tr = J(st + '.done');
    W(evOf(tag) + '.tmp', { pot: p, flop: f, budget: tag, updates: tag === 'half' ? half : 2 * half, dealsPerUpdate: BATCH, deals: (tag === 'half' ? half : 2 * half) * BATCH, samples: o.samples, training: tr, evaluationSeconds: secs[tag], hands });
    fs.renameSync(evOf(tag) + '.tmp', evOf(tag));
  }
  for (const s of [st1, st2]) { fs.rmSync(s, { force: true }); fs.rmSync(s + '.done', { force: true }); }
  return (Date.now() - t0) / 1000;
}
// run <dir> <mwcli> [deals] [jobs] [threads] [samples]: every flop of every prepared pot, round by round (flop 0 of every
// pot, then flop 1, ...), at most 6 at a time; a finished flop is kept, a cut-off one is solved again.
async function run(dir, mw, o = {}) {
  o = { deals: DEALS, samples: SAMPLES, ...o };
  const limit = +process.env.EIGHTMAX_THREADS || require('os').cpus().length;
  const jobs = Math.max(1, Math.min(6, o.jobs || Math.floor(limit / 2))), threads = Math.max(1, o.threads || Math.floor(limit / jobs));
  o.threads = threads;
  const tasks = [], pots = POTS.filter(pt => fs.existsSync(path.join(potDir(dir, pt.p), 'meta.json')));
  const nF = Math.max(...pots.map(pt => J(path.join(potDir(dir, pt.p), 'meta.json')).flops.length));
  for (let f = 0; f < nF; f++) for (const pt of pots) if (f < J(path.join(potDir(dir, pt.p), 'meta.json')).flops.length) tasks.push({ p: pt.p, f });
  const isDone = (t) => ['half', 'full'].every(tag => fs.existsSync(path.join(potDir(dir, t.p), 'ev-' + t.f + '-' + tag + '.json')));
  let finished = tasks.filter(isDone).length; const total = tasks.length, t0 = Date.now(), times = [];
  const say = o.log || console.log;
  say(total + ' flop solves (' + finished + ' already finished), ' + o.deals.toLocaleString('en-US') + ' sampled deals each, ' + jobs + ' at a time with ' + threads + ' threads each (thread limit ' + limit + ')');
  let k = 0;
  const worker = async () => {
    while (k < tasks.length) {
      const t = tasks[k++]; if (isDone(t)) continue;
      const s = await oneFlop(dir, mw, t.p, t.f, o); finished++;
      if (s != null) times.push(s);
      const per = times.length ? (Date.now() - t0) / 1000 / times.length : null, left = per != null ? per * (total - finished) / 3600 : null;
      say('  pot ' + t.p + ' flop ' + t.f + ' done in ' + (s / 60).toFixed(1) + ' min; ' + finished + ' of ' + total + (left != null ? '; about ' + left.toFixed(1) + ' h left' : ''));
    }
  };
  await Promise.all(Array.from({ length: jobs }, worker));
}

// ---------------- the statistics of the plan ----------------
function comboOf(c) { const a = Math.min(c[0], c[1]), b = Math.max(c[0], c[1]); return a * 51 - a * (a + 1) / 2 + b - 1; }
function loadPot(dir, pot) {
  const d = potDir(dir, pot.p), mf = path.join(d, 'meta.json'); if (!fs.existsSync(mf)) return null;
  const meta = J(mf), w = new Float64Array(NC), rF = meta.reach[meta.first];
  for (let k = 0; k < NC; k++) w[k] = rF[k] >= P19.REACH_MIN ? pi[k] * rF[k] : 0;
  const per = { half: [], full: [] };
  meta.flops.forEach((_, f) => {
    for (const tag of ['half', 'full']) {
      const ef = path.join(d, 'ev-' + f + '-' + tag + '.json'); if (!fs.existsSync(ef)) { per[tag].push(null); continue; }
      const s = new Float64Array(NC), c = new Float64Array(NC);
      for (const h of J(ef).hands) { const k = EM.CLS[comboOf(h.cards)]; s[k] += h.mixed / meta.pot; c[k]++; }
      per[tag].push({ s, c });
    }
  });
  const complete = meta.flops.map((_, f) => per.half[f] && per.full[f] ? f : -1).filter(f => f >= 0);
  return { meta, w, per, complete, est0: Float64Array.from(meta.estimate[meta.first]) };
}
// S_p(k) over a list of flop indices (repeats count again); null where the class has no hand
function shares(P, idx, tag = 'full') {
  const s = new Float64Array(NC), c = new Float64Array(NC);
  for (const f of idx) { const x = P.per[tag][f]; if (!x) continue; for (let k = 0; k < NC; k++) { s[k] += x.s[k]; c[k] += x.c[k]; } }
  return Array.from(s, (v, k) => (c[k] ? v / c[k] : null));
}
function wmean(P, f) { let s = 0, d = 0; for (let k = 0; k < NC; k++) { if (!(P.w[k] > 0)) continue; const v = f(k); if (v == null || !Number.isFinite(v)) continue; s += P.w[k] * v; d += P.w[k]; } return d > 0 ? s / d : null; }
const biasOf = (P, S, E) => wmean(P, k => (S[k] == null ? null : S[k] - E[k]));
const mseOf = (P, S, E) => wmean(P, k => (S[k] == null ? null : (S[k] - E[k]) ** 2));
const meanOf = (P, S) => wmean(P, k => S[k]);
function convergence(P) { const H = shares(P, P.complete, 'half'), F = shares(P, P.complete, 'full'); return wmean(P, k => (H[k] == null || F[k] == null ? null : Math.abs(H[k] - F[k]))); }
const pct = (x, lo, hi) => { const a = x.slice().sort((p, q) => p - q), at = (q) => a[Math.min(a.length - 1, Math.max(0, Math.floor(q * a.length)))]; return [at(lo), at(hi)]; };
const ci95 = (x) => pct(x, 0.025, 0.975);
function resamples(nFlops, seed, B = NBOOT) { const rnd = mulberry32(seed), out = []; for (let b = 0; b < B; b++) { const r = new Array(nFlops); for (let i = 0; i < nFlops; i++) r[i] = Math.floor(rnd() * nFlops); out.push(r); } return out; }
// golden-section minimum of a function of lambda in [a, b]
function golden(fn, a, b, tol = 1e-6) { const g = (Math.sqrt(5) - 1) / 2; let c = b - g * (b - a), d = a + g * (b - a), fc = fn(c), fd = fn(d); while (b - a > tol) { if (fc < fd) { b = d; d = c; fd = fc; c = b - g * (b - a); fc = fn(c); } else { a = c; c = d; fc = fd; d = a + g * (b - a); fd = fn(d); } } return (a + b) / 2; }
const grid = () => { const g = []; for (let i = 0; i <= Math.round((LAMBDA_MAX - LAMBDA_MIN) / GRID); i++) g.push(+(LAMBDA_MIN + i * GRID).toFixed(2)); return g; };

// ---------------- P29: the model at first3 = 0 is the 5.18 model ----------------
function unrle(DL, s) { let o = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '.') { o += s[i + 1].repeat(DL.alph.indexOf(s[i + 2]) + 4); i += 2; } else o += s[i]; } return o; }
const ALPH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function rle(s) { let o = ''; for (let i = 0; i < s.length;) { let j = i; while (j < s.length && s[j] === s[i] && j - i < 67) j++; const run = j - i; o += run >= 4 ? '.' + s[i] + ALPH[run - 4] : s.slice(i, j); i = j; } return o; }
const libOf = (n) => (n === 6 ? EM.DEEP_LIB6 : EM.DEEP_LIB);
// a chart of pf-5.29-3w-v1 solved as tools/gen_deep.js (MAXIT 2500, TOL 0.001), packed and loaded as a library chart is
function solveChart(n, S, first3) {
  const t0 = Date.now(), m = modelTree(n, S, first3), ex = m.solve({ maxIter: 2500, tol: 0.001 }), pack = m.pack(), q = modelTree(n, S, first3); q.load(pack); q.evaluate();
  return { m: q, data: rle(pack), iterations: m.iterations, exploitability: ex, exploitabilityPacked: q.exploitability(), seconds: (Date.now() - t0) / 1000 };
}
const p29Cache = new Map();   // P29 is deterministic: computed once per set of charts in a process
function p29(log, charts = CHARTS) {
  const ck = JSON.stringify(charts); if (p29Cache.has(ck)) return p29Cache.get(ck);
  const mv = (x) => { const o = new Float64Array(NC); for (let y = 0; y < NC; y++) { const v = x[y]; if (!(v > 0)) continue; for (let h = 0; h < NC; h++) o[h] += MT[y * NC + h] * v; } return o; };
  const out = { a: { pots: 0, largest: 0 }, b: { pots: 0, largest: 0 }, c: [] };
  for (const [n, S] of charts) {
    const m = chart(n, S), w0 = modelTree(n, S, 0); w0.load(unrle(libOf(n), libOf(n).data[S])); w0.evaluate();
    P19.visit(m, (nd, reach) => {
      if (nd.type !== 2 || nd.allIn || nd.players.length !== 3) return;
      const a = m.estShare3(nd.id, reach), b = w0.estShare3(nd.id, reach);
      for (const p of nd.players) for (let h = 0; h < NC; h++) out.a.largest = Math.max(out.a.largest, Math.abs(a[p][h] - b[p][h]));
      out.a.pots++;
    });
    // (b) at first3 = 0.5, the values the model trains with against those implied by its estShare3 (the 5.26 check)
    const t = modelTree(n, S, 0.5); t.iterate(300); t.evaluate();
    P19.visit(t, (nd, reach) => {
      if (nd.type !== 2 || nd.allIn || nd.players.length !== 3 || !nd.B) return;
      const s3 = t.estShare3(nd.id, reach), Rv = reach.map(mv);
      for (const a of nd.players) {
        const o = nd.players.filter(y => y !== a); let main = 0, other = 0;
        for (const l of nd.pots) if (l.eligible.includes(a)) { if (l.eligible.length === 3) main += l.amount; else other += l.amount; }
        if (other) continue;
        const base = t.stacks[a] - t.dead[a] - nd.cb[a];
        for (let h = 0; h < NC; h++) {
          let env = 1; for (let p = 0; p < t.n; p++) if (!nd.players.includes(p)) env *= Rv[p][h];
          const den = env * Rv[o[0]][h] * Rv[o[1]][h]; if (den < 1e-6) continue;
          out.b.largest = Math.max(out.b.largest, Math.abs((nd.B.V[a][h] / den - base) / main - s3[a][h]));
        }
      }
      out.b.pots++;
    });
    const c = solveChart(n, S, 0), same = c.data === libOf(n).data[S];
    out.c.push({ chart: n + '-max ' + S + ' bb', iterations: c.iterations, identicalToShipped518: same, seconds: c.seconds });
    if (log) log('P29 ' + n + '-max ' + S + ' bb: first3 = 0 solved as gen_deep, ' + c.iterations + ' iterations, the data string of the shipped 5.18 chart: ' + (same ? 'identical' : 'DIFFERENT'));
  }
  out.a.pass = out.a.pots > 0 && out.a.largest <= 1e-15; out.b.pass = out.b.pots > 0 && out.b.largest <= 1e-12; out.c.pass = out.c.every(x => x.identicalToShipped518);
  out.pass = out.a.pass && out.b.pass && out.c.pass;
  p29Cache.set(ck, out);
  return out;
}

// ---------------- the SB range change (item 8) ----------------
function rangeTables(m) {
  const n = m.n, sb = n - 2, bb = n - 1, K = EM.DEEP_KIND, out = { sbFacingOpen: {}, bbFacingOpenAndSbCall: {}, sbCallByClass: {} };
  const kindName = (k) => (k === K.FOLD ? 'fold' : k === K.CALL ? 'call' : k === K.RAISE ? 'threeBet' : 'allIn');
  P19.visit(m, (nd) => {
    if (nd.type !== 0) return;
    const vol = nd.line.filter(e => e.kind !== 0);
    const freq = () => { const r = { fold: 0, call: 0, threeBet: 0, allIn: 0 }; let d = 0; for (let h = 0; h < NC; h++) d += pi[h]; nd.acts.forEach((a, i) => { let s = 0; for (let h = 0; h < NC; h++) s += pi[h] * nd.avg[i * NC + h]; r[kindName(a.kind)] += s / d; }); return r; };
    if (nd.x === sb && vol.length === 1 && vol[0].kind === K.RAISE && vol[0].x < sb) {
      out.sbFacingOpen[m.positions[vol[0].x]] = freq();
      const ci = nd.acts.findIndex(a => a.kind === K.CALL); if (ci >= 0) out.sbCallByClass[m.positions[vol[0].x]] = Array.from({ length: NC }, (_, h) => nd.avg[ci * NC + h]);
    }
    if (nd.x === bb && vol.length === 2 && vol[0].kind === K.RAISE && vol[1].x === sb && vol[1].kind === K.CALL) out.bbFacingOpenAndSbCall[m.positions[vol[0].x]] = freq();
  });
  return out;
}
function rangeChange(lambda, log, charts = CHARTS) {
  const res = [];
  for (const [n, S] of charts) {
    const base = rangeTables(chart(n, S)), c = solveChart(n, S, lambda), corr = rangeTables(c.m);
    const pot = POTS.find(x => x.n === n && x.S === S && x.caller === 'SB'), opener = pot.text.split(' ')[0];
    const cls = (base.sbCallByClass[opener] || []).map((v, h) => ({ class: EM.CLASS_NAMES[h], base: v, corrected: corr.sbCallByClass[opener] ? corr.sbCallByClass[opener][h] : null })).filter(x => x.corrected != null && Math.abs(x.corrected - x.base) >= 0.005).sort((a, b) => (a.corrected - a.base) - (b.corrected - b.base));
    res.push({ chart: n + '-max ' + S + ' bb', lambda, iterations: c.iterations, exploitabilityPacked: c.exploitabilityPacked, sbFacingOpen: { base: base.sbFacingOpen, corrected: corr.sbFacingOpen }, bbFacingOpenAndSbCall: { base: base.bbFacingOpenAndSbCall, corrected: corr.bbFacingOpenAndSbCall }, opener, sbCallChangeByClass: cls });
    if (log) log('range change ' + n + '-max ' + S + ' bb: SB call facing an open, ' + Object.keys(base.sbFacingOpen).map(x => x + ' ' + (base.sbFacingOpen[x].call * 100).toFixed(1) + '% -> ' + (corr.sbFacingOpen[x] ? (corr.sbFacingOpen[x].call * 100).toFixed(1) : '?') + '%').join(', '));
  }
  return res;
}

// summary.txt: what the launcher prints at the end, in words
const f2 = (x) => (x == null ? '-' : (x * 100).toFixed(2)), iv = (c) => (c ? ' [' + f2(c[0]) + ', ' + f2(c[1]) + ']' : '');
function summary(out) {
  const L = ['EightMax 5.29 three-way check (' + out.method + ', model ' + out.model + ')' + (out.quick ? ': QUICK TRIAL, not a result' : ''), '',
    'Range-mean share of the first seat to act after the flop, solved vs the 5.18 estimate (points of the pot; negative: the estimate is too high).'];
  for (const r of out.pots) L.push('  pot ' + r.p + ' (' + r.set + ') ' + r.chart + ', ' + r.text + ': ' + r.firstToAct + ' solved ' + f2(r.meanShare.solved) + ', estimate ' + f2(r.meanShare.estimate) + ', bias ' + f2(r.bias) + iv(r.biasCI) + ', ' + r.flops + ' of ' + r.flopsPlanned + ' flops, ' + (out.quick ? 'half vs full ' : DEALS / 2e6 + 'M vs ' + DEALS / 1e6 + 'M ') + f2(r.convergence.halfVsFull) + (r.convergence.converged ? ' (converged)' : ' (NOT converged)'));
  L.push('', 'C7: pooled bias ' + f2(out.C7.pooledBias) + iv(out.C7.pooledCI) + '; SB-caller pots ' + f2(out.C7.sbCallerPooled.bias) + iv(out.C7.sbCallerPooled.ci) + '; in-position-caller pots ' + f2(out.C7.inPositionCallerPooled.bias) + iv(out.C7.inPositionCallerPooled.ci) + ': ' + out.C7.verdict);
  if (out.P29) L.push('P29: ' + (out.P29.pass ? 'PASS' : 'FAIL') + ' (a: largest ' + out.P29.a.largest.toExponential(1) + ' over ' + out.P29.a.pots + ' pots; b: largest ' + out.P29.b.largest.toExponential(1) + ' over ' + out.P29.b.pots + ' pots; c: ' + out.P29.c.map(c => c.chart + ' ' + (c.identicalToShipped518 ? 'identical' : 'DIFFERENT')).join(', ') + ')');
  if (out.F8 && out.F8.lambda != null) L.push('F8: lambda_hat ' + out.F8.lambda.toFixed(4) + (out.F8.atBoundary ? ' (AT THE BOUNDARY)' : '') + ', bootstrap interval [' + out.F8.lambdaCI.map(x => x.toFixed(2)).join(', ') + ']; fit pots, bias before -> after: ' + out.F8.fitPots.map(x => 'pot ' + x.p + ' ' + f2(x.biasBefore) + ' -> ' + f2(x.biasAfter)).join(', '));
  if (out.H8) L.push('H8: pooled D ' + out.H8.pooledD.toExponential(3) + ' [' + out.H8.ci.map(x => x.toExponential(2)).join(', ') + '], D > 0 on ' + out.H8.positive + ' held-out pots: ' + out.H8.verdict + '; held-out bias before -> after: ' + out.H8.heldOutPots.map(x => 'pot ' + x.p + ' ' + f2(x.biasBefore) + ' -> ' + f2(x.biasAfter)).join(', '));
  if (out.rangeChange) {
    L.push('', 'SB calling range, lambda 0 (the 5.18 charts) -> lambda ' + out.rangeChange[0].lambda.toFixed(4) + (out.quick ? ' (quick trial: lambda 0.5 only exercises the tables)' : '') + ' (percent of hands, pi-weighted):');
    for (const c of out.rangeChange) {
      L.push('  ' + c.chart + ', SB facing an open: ' + Object.keys(c.sbFacingOpen.base).map(x => x + ' call ' + (c.sbFacingOpen.base[x].call * 100).toFixed(1) + ' -> ' + (c.sbFacingOpen.corrected[x] ? (c.sbFacingOpen.corrected[x].call * 100).toFixed(1) : '?') + ', 3-bet ' + ((c.sbFacingOpen.base[x].threeBet + c.sbFacingOpen.base[x].allIn) * 100).toFixed(1) + ' -> ' + (c.sbFacingOpen.corrected[x] ? ((c.sbFacingOpen.corrected[x].threeBet + c.sbFacingOpen.corrected[x].allIn) * 100).toFixed(1) : '?')).join('; '));
      L.push('    BB call facing an open and an SB call: ' + Object.keys(c.bbFacingOpenAndSbCall.base).map(x => x + ' ' + (c.bbFacingOpenAndSbCall.base[x].call * 100).toFixed(1) + ' -> ' + (c.bbFacingOpenAndSbCall.corrected[x] ? (c.bbFacingOpenAndSbCall.corrected[x].call * 100).toFixed(1) : 'no such spot')).join(', '));
      L.push('    SB call by class facing ' + c.opener + ' (changes of 0.5 points or more, largest drop first): ' + (c.sbCallChangeByClass.slice(0, 24).map(x => x.class + ' ' + (x.base * 100).toFixed(0) + '->' + (x.corrected * 100).toFixed(0)).join(', ') || 'none'));
    }
  }
  L.push('', 'S9: ' + out.S9.verdict + (out.S9.statement ? '\n' + out.S9.statement : ''));
  return L.join('\n') + '\n';
}

// ---------------- report: P29, C7, F8, H8, S9 ----------------
// quick (the hosted Windows check and -Quick on the PC): P29 and the range tables of the six-max 25 bb chart only
function report(dir, quick, log = console.log, charts = quick ? [[6, 25]] : CHARTS) {
  const pots = POTS.map(pt => ({ pot: pt, P: loadPot(dir, pt) })).filter(x => x.P && x.P.complete.length);
  const out = { release: '5.29', plan: 'plan-5.29.json', method: METHOD, model: MODEL, quick: !!quick, pots: [] };
  for (const { pot, P } of pots) {
    const idx = P.complete, S = shares(P, idx), conv = convergence(P);
    out.pots.push({ p: pot.p, set: pot.set, chart: P.meta.chart, caller: pot.caller, text: pot.text, firstToAct: P.meta.firstPosition, flops: idx.length, flopsPlanned: P.meta.flops.length,
      convergence: { halfVsFull: conv, converged: conv != null && conv < 0.01 }, meanShare: { solved: meanOf(P, S), estimate: meanOf(P, P.est0.map((v, k) => (S[k] == null ? null : v))) }, bias: biasOf(P, S, P.est0), mae: wmean(P, k => (S[k] == null ? null : Math.abs(S[k] - P.est0[k]))) });
  }
  const byP = (p) => pots.find(x => x.pot.p === p), rowP = (p) => out.pots.find(x => x.p === p);
  const conv = out.pots.filter(r => r.convergence.converged && r.flops === r.flopsPlanned), convP = conv.map(r => r.p);
  // C7: bootstrap of B_p over the flops of each set (sets F and H resampled independently)
  const nF = (set) => { const r = out.pots.find(x => x.set === set); return r ? r.flops : 0; };
  const bootF = resamples(nF('fit'), SEED_C7), bootH = resamples(nF('held-out'), SEED_C7 + 1);
  const bootB = (p, b) => { const x = byP(p), idx = (x.pot.set === 'fit' ? bootF : bootH)[b].map(i => x.P.complete[i]); return biasOf(x.P, shares(x.P, idx), x.P.est0); };
  const biasCI = {}, pooled = [], pooledSB = [], pooledIP = [];
  for (const p of convP) biasCI[p] = [];
  for (let b = 0; b < NBOOT && convP.length; b++) {
    let s = 0, sSB = 0, nSB = 0, sIP = 0, nIP = 0;
    for (const p of convP) { const v = bootB(p, b); biasCI[p].push(v); s += v; if (byP(p).pot.caller === 'SB') { sSB += v; nSB++; } else { sIP += v; nIP++; } }
    pooled.push(s / convP.length); if (nSB) pooledSB.push(sSB / nSB); if (nIP) pooledIP.push(sIP / nIP);
  }
  for (const r of out.pots) if (biasCI[r.p]) r.biasCI = ci95(biasCI[r.p]);
  const pooledBias = convP.length ? conv.reduce((a, r) => a + r.bias, 0) / convP.length : null;
  const mean = (l) => (l.length ? l.reduce((a, r) => a + r.bias, 0) / l.length : null);
  const sbPots = conv.filter(r => r.caller === 'SB'), ipPots = conv.filter(r => r.caller !== 'SB');
  out.C7 = { converged: convP.length, pooledBias, pooledCI: pooled.length ? ci95(pooled) : null, sbCallerPooled: { bias: mean(sbPots), ci: pooledSB.length ? ci95(pooledSB) : null }, inPositionCallerPooled: { bias: mean(ipPots), ci: pooledIP.length ? ci95(pooledIP) : null } };
  const short = out.pots.filter(r => r.flopsPlanned !== 32);   // the plan's sets have 32 flops; a pipeline check has fewer
  if (quick || out.pots.length < 8 || short.length) out.C7.verdict = 'NO VERDICT: ' + (quick ? 'a quick trial' : out.pots.length < 8 ? out.pots.length + ' of 8 pots have values' : 'a check with ' + short[0].flopsPlanned + ' flop(s) a pot (the plan has 32)');
  else {
    const sign = Math.sign(pooledBias || 0), ci = out.C7.pooledCI;
    const a = convP.length >= 7, b = ci && (ci[0] > 0 || ci[1] < 0), sameSign = conv.filter(r => Math.sign(r.bias) === sign).length, c = convP.length === 7 ? sameSign === 7 : sameSign >= 7;
    const d = conv.every(r => !(sign < 0 ? r.biasCI[0] > 0 : r.biasCI[1] < 0));
    out.C7.conditions = { a_atLeast7Converged: a, b_pooledExcludes0: !!b, c_sameSign: sameSign + ' of ' + convP.length, c: c, d_noneOpposite: d };
    out.C7.verdict = a && b && c && d ? 'CONSISTENT' : 'NOT CONSISTENT';
  }
  log('C7: pooled bias ' + (pooledBias != null ? (pooledBias * 100).toFixed(2) + ' points' : '-') + (out.C7.pooledCI ? ' [' + out.C7.pooledCI.map(x => (x * 100).toFixed(2)).join(', ') + ']' : '') + ': ' + out.C7.verdict);
  // P29 (before any fit)
  // P29 is computed on every run (a deterministic check of the program on this PC); it gates the fit
  { out.P29 = p29(log, charts); log('P29: ' + (out.P29.pass ? 'PASS' : 'FAIL') + ' (a ' + out.P29.a.largest.toExponential(1) + ' over ' + out.P29.a.pots + ' pots; b ' + out.P29.b.largest.toExponential(1) + ' over ' + out.P29.b.pots + ' pots)'); }
  // F8 and H8
  if (out.C7.verdict === 'CONSISTENT' && out.P29.pass) {
    const fit = pots.filter(x => x.pot.set === 'fit' && convP.includes(x.pot.p)), held = pots.filter(x => x.pot.set === 'held-out' && convP.includes(x.pot.p));
    const Sfit = fit.map(x => shares(x.P, x.P.complete)), obj = (lam) => fit.reduce((a, x, i) => a + mseOf(x.P, Sfit[i], estimateAt(x.P.meta, lam)), 0);
    const G = grid(), vals = G.map(obj); let bi = 0; for (let i = 1; i < G.length; i++) if (vals[i] < vals[bi]) bi = i;
    const lam = golden(obj, G[Math.max(0, bi - 1)], G[Math.min(G.length - 1, bi + 1)]), boundary = bi === 0 || bi === G.length - 1;
    // information: lambda_hat refitted on resamples of set F (the grid, step 0.01)
    const Eg = fit.map(x => G.map(l => estimateAt(x.P.meta, l))), bootL = resamples(nF('fit'), SEED_LAM).map(r => { const Sb = fit.map(x => shares(x.P, r.map(i => x.P.complete[i]))); let best = 0, bv = Infinity; G.forEach((l, gi) => { const v = fit.reduce((a, x, i) => a + mseOf(x.P, Sb[i], Eg[i][gi]), 0); if (v < bv) { bv = v; best = l; } }); return best; });
    out.F8 = { lambda: lam, atBoundary: boundary, objective: obj(lam), objectiveAt0: obj(0), lambdaCI: ci95(bootL), fitPots: fit.map((x, i) => ({ p: x.pot.p, biasBefore: rowP(x.pot.p).bias, biasAfter: biasOf(x.P, Sfit[i], estimateAt(x.P.meta, lam)), mseBefore: mseOf(x.P, Sfit[i], x.P.est0), mseAfter: mseOf(x.P, Sfit[i], estimateAt(x.P.meta, lam)) })) };
    log('F8: lambda_hat ' + lam.toFixed(4) + (boundary ? ' (AT THE BOUNDARY)' : '') + ', 95% interval (information) [' + out.F8.lambdaCI.map(x => x.toFixed(2)).join(', ') + ']');
    const Sh = held.map(x => shares(x.P, x.P.complete)), E0 = held.map(x => x.P.est0), El = held.map(x => estimateAt(x.P.meta, lam));
    const Dq = held.map((x, i) => mseOf(x.P, Sh[i], E0[i]) - mseOf(x.P, Sh[i], El[i])), pooledD = Dq.reduce((a, b) => a + b, 0) / Dq.length;
    const bootD = resamples(nF('held-out'), SEED_H8).map(r => held.reduce((a, x, i) => { const Sb = shares(x.P, r.map(j => x.P.complete[j])); return a + mseOf(x.P, Sb, E0[i]) - mseOf(x.P, Sb, El[i]); }, 0) / held.length);
    const ciD = ci95(bootD), positive = Dq.filter(d => d > 0).length;
    const pass = ciD[0] > 0 && (held.length === 3 ? positive === 3 : positive >= 3);
    out.H8 = { lambda: lam, pooledD, ci: ciD, positive: positive + ' of ' + held.length, verdict: pass ? 'PASS' : 'FAIL', heldOutPots: held.map((x, i) => ({ p: x.pot.p, D: Dq[i], mseBefore: mseOf(x.P, Sh[i], E0[i]), mseAfter: mseOf(x.P, Sh[i], El[i]), biasBefore: biasOf(x.P, Sh[i], E0[i]), biasAfter: biasOf(x.P, Sh[i], El[i]) })) };
    log('H8: pooled D ' + pooledD.toExponential(3) + ' [' + ciD.map(x => x.toExponential(2)).join(', ') + '], D > 0 on ' + out.H8.positive + ' held-out pots: ' + out.H8.verdict);
    out.rangeChange = rangeChange(lam, log, charts);
  } else if (out.C7.verdict === 'CONSISTENT') out.F8 = { verdict: 'not fitted: P29 failed' };
  else if (quick) out.rangeChange = rangeChange(0.5, log, charts);   // the quick trial runs the tables once (lambda 0.5 is not a result)
  // S9
  const sbNeg = out.C7.sbCallerPooled.ci && out.C7.sbCallerPooled.ci[1] < 0;
  out.S9 = quick || out.pots.length < 8 || short.length ? { verdict: 'NO VERDICT (' + (quick ? 'quick trial' : short.length && out.pots.length === 8 ? 'not the plan\'s 32 flops a pot' : 'incomplete') + ')' }
    : out.C7.verdict === 'CONSISTENT' && out.H8 && out.H8.verdict === 'PASS' ? { verdict: 'library 5.29 (pf-5.29-3w-v1 at lambda ' + out.H8.lambda.toFixed(4) + ') is shown first', lambda: out.H8.lambda }
    : { verdict: 'library 5.18 stays first', sbThreeWayCallsTooWide: !!sbNeg, statement: sbNeg ? 'SB three-way calls in the 5.18 charts are too wide (the estimate gives the small blind more of a three-way pot than the solves do).' : null };
  log('S9: ' + out.S9.verdict + (out.S9.statement ? '. ' + out.S9.statement : ''));
  WP(path.join(dir, 'three-report-5.29.json'), out);
  if (out.rangeChange) WP(path.join(dir, 'three-range-change.json'), { lambda: out.rangeChange[0].lambda, quickTrial: !!quick, charts: out.rangeChange });
  fs.writeFileSync(path.join(dir, 'summary.txt'), summary(out));
  return out;
}

module.exports = { summary, rangeChange, POTS, CHARTS, MODEL, METHOD, DEALS, BATCH, SAMPLES, drawFlops, prep, run, report, p29, loadPot, shares, biasOf, mseOf, estimateAt, solveChart, rangeTables, rle, unrle, mulberry32, resamples, golden, grid, chart, potAt, orderOf };
if (require.main === module) {
  const [cmd, ...a] = process.argv.slice(2);
  const done = (p) => p.then(() => process.exit(0), (e) => { console.error(e.message || e); process.exit(1); });
  if (cmd === 'draw') { const d = drawFlops(); WP(a[0], d); console.log('F: ' + d.flops.filter(f => f.set === 'F').map(f => f.text).join(' ') + '\nH: ' + d.flops.filter(f => f.set === 'H').map(f => f.text).join(' ')); }
  else if (cmd === 'prep') prep(a[0], a[1], a[2]);
  else if (cmd === 'run') done(run(a[0], a[1], { deals: +a[2] || DEALS, jobs: +a[3] || 0, threads: +a[4] || 0, samples: +a[5] || SAMPLES }));
  else if (cmd === 'report') report(a[0], a[1] === 'quick');
  else { console.error('usage: node pf529.js draw|prep|run|report ...'); process.exit(2); }
}
