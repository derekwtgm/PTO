'use strict';
// EightMax 5.20: the heads-up postflop solver with rake (DESIGN-5.20 sections 3.3, 3.5, 4 and 7; plan C1(d), C1(g)).
//
//   closed form   the river spot of tools/test_native_host.js (pot 10, stack 10, one 100% bet, QQ against AA and KT)
//                 with rake r, fold rake R0 = min(cap, rP) and call rake R1 = min(cap, r(P + 2B)): the caller calls
//                 with c = (P - R0) / (P + B - R0), the bettor bluffs KT with b = B / (P + B - R1); within 0.015 for
//                 the JS core, wasm-simd, wasm-scalar and the native host (2,000 iterations or 0.01% of the pot)
//   rake array    the JS core and both WebAssembly cores read one array (bits); the native host's terminal rake is
//                 within 1e-6 P0 of the JS one on the same tree (the host prints it to 7 decimals)
//   C1(d)         (5.25) native against the JS core by the agreement rules A1-A3 of 5.21 at 100 and 1,000 iterations
//                 (one turn spot, without rake and 5% capped at 1 bb; A1 only without rake, A1r with it); and
//                 tools/c1d520.js on the first preset (Ks7d2c, tree fast): rake array, root values, exploitability
//                 for each pair of cores, native against JS, the closed form (the full check runs all four presets)
//   worker        a raked spot solved through the worker path (post-build, engineCfg) equals PostflopGame called
//                 directly with a hand-written engine cfg, bit for bit
//   note          a raked solve that stops at maxIter above its target says 'raked game: target not reached; ...' (worker
//                 and native host); one that reaches its target, and an unraked one, say nothing
//   saves         EM8SOL3 for raked solves, EM8SOL2 byte layout otherwise; load keeps the rake and a re-solve from
//                 the loaded cfg reproduces the solve; EM8SOL3 without rake and rake inside EM8SOL2 are refused;
//                 the 5.19 host refuses EM8SOL3 ("Not an EightMax solution file"; EM_TEST_OLD519_HOST, or build/linux/eightmax
//                 beside the 5.19 source directory EM_TEST_OLD519; a skipped subtest without it)
//   GPU           with an (emulated) GPU, a raked solve with the GPU box on equals the same solve with it off
//   refusals      ICM + rake, rates and caps out of range (JS and native, the same messages)
//   unchanged     an unraked engine cfg has no rake key; unraked results carry no raked field
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const EM = require('../tools/loadlib');
for (const l of ['lib_wasm.js', 'lib_postflop.js', 'worker.js']) require('../web/' + l);
const build = require('./native_build');
const { withHost, home } = require('./checkpoint_host');

const R = '23456789TJQKA', S = 'cdhs', card = (t) => 4 * R.indexOf(t[0]) + S.indexOf(t[1]);
function handId(t) { let a = card(t.slice(0, 2)), b = card(t.slice(2, 4)); if (a > b) [a, b] = [b, a]; return a * (103 - a) / 2 + b - a - 1; }
const weights = (hs) => { const w = Array(1326).fill(0); for (const h of hs) w[handId(h)] = 1; return w; };
const bitsOf = (a) => Buffer.from(Float64Array.from(a).buffer).toString('hex');
const dbl = (x) => { const b = Buffer.alloc(8); b.writeDoubleBE(x); return b.toString('hex'); };

// the closed-form river spot (app/host form); rake {rate, cap?} or null
const riverSpot = (rake) => ({ board: ['2c', '4d', '7h', '9s', 'Jc'].map(card), pot: 10, stack: 10, ranges: [weights(['QhQd']), weights(['AsAd', 'KsTh'])],
  sizes: { bet: [['', ''], ['', ''], ['', '100']], raise: [['', ''], ['', ''], ['', '']] }, compress: 0, iso: 0, gpu: 0, forceAllin: 0, maxBets: 1, ...(rake ? { rake } : {}) });
const CASES = [
  { name: 'rake 25%, no cap', rake: { rate: 0.25 }, call: 0.428571, bluff: 0.8 },
  { name: 'rake 25% capped at 5 bb', rake: { rate: 0.25, cap: 5 }, call: 0.428571, bluff: 0.666667 },
  { name: 'no rake', rake: null, call: 0.5, bluff: 0.5 }
];
// the closed form itself (design section 7)
for (const c of CASES) {
  const P = 10, B = 10, r = c.rake ? c.rake.rate : 0, cap = c.rake && c.rake.cap != null ? c.rake.cap : Infinity;
  const R0 = Math.min(cap, r * P), R1 = Math.min(cap, r * (P + 2 * B));
  assert.ok(Math.abs((P - R0) / (P + B - R0) - c.call) < 1e-6 && Math.abs(B / (P + B - R1) - c.bluff) < 1e-6, c.name);
}
// a small deterministic turn spot (ranges of about 40 combinations) with the app's Fast tree
function rangeOf(seed, board) {
  let x = seed >>> 0; const rnd = () => { x = (x + 0x6D2B79F5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const w = Array(1326).fill(0); let k = 0;
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++, k++) if (!board.includes(a) && !board.includes(b) && rnd() < 0.03) w[k] = Math.round((0.2 + 0.8 * rnd()) * 1000) / 1000;
  return w;
}
const FAST = { bet: [['', '33'], ['75', '75'], ['75', '75']], raise: [['a', 'a'], ['a', 'a'], ['a', 'a']], donk: ['', '', ''] };
function turnSpot(rake, extra = {}) {
  const board = ['Ks', '7d', '2c', '5h'].map(card);
  return { board, pot: 6, stack: 40, maxBets: 3, reraise: 'allin', forceAllin: 0.2, ranges: [rangeOf(11, board), rangeOf(12, board)],
    sizes: { bet: FAST.bet.map(r => r.slice()), raise: FAST.raise.map(r => r.slice()), donk: FAST.donk.slice() }, iso: 1, gpu: 0, compress: 0, ...extra, ...(rake ? { rake } : {}) };
}

const MODS = {};
function game(cfg, mode) {
  const ec = EM.postflopEngineCfg({ ...cfg, engine: mode === 'js' ? 'js' : undefined });
  if (cfg.compress != null) ec.compress = cfg.compress;
  if (mode !== 'js') {
    if (!MODS[mode]) MODS[mode] = new WebAssembly.Module(Buffer.from(mode === 'simd' ? EM.PF_WASM_B64 : EM.PF_WASM_SCALAR_B64, 'base64'));
    EM._pfModule = MODS[mode]; EM._pfKind = mode === 'simd' ? 'wasm-simd' : 'wasm';
  }
  const g = EM.PostflopGame(ec);
  assert.equal(g.engine.replace('-16bit', ''), { js: 'js', simd: 'wasm-simd', scalar: 'wasm' }[mode]);
  return g;
}
function solveTo(g, maxIt, targetPct) {
  let ex = null;
  while (g.iterations < maxIt) { g.iterate(100); ex = g.exploitability(); if (ex.pct < targetPct) break; }
  return ex;
}
// call frequency of QQ facing the bet and KT's bluff frequency, from a node reader (JS nodeInfo or the host)
async function closedFormFreqs(node, combosIP) {
  const ip = await node([0]), oop = await node([0, 1]);
  const kt = combosIP.indexOf(handId('KsTh')), aa = combosIP.indexOf(handId('AsAd')), nq = combosIP.length;
  assert.equal(ip.actions.length, 2); assert.equal(oop.actions.length, 2);
  return { bluff: ip.strategy[nq + kt], value: ip.strategy[nq + aa], call: oop.strategy[1] };
}

const hostExe = () => process.env.EM_TEST_HOST || build.host().exe;
const hostSkip = (() => { try { return !hostExe() && 'no native host'; } catch (e) { return 'native host unavailable: ' + String(e.message).split('\n')[0]; } })();
// the 5.19 Linux host: EM_TEST_OLD519_HOST, or build/linux/eightmax beside the 5.19 source directory EM_TEST_OLD519
const OLD_HOST = process.env.EM_TEST_OLD519_HOST || (process.env.EM_TEST_OLD519 ? path.join(process.env.EM_TEST_OLD519, '..', 'build', 'linux', 'eightmax') : null);
const oldSkip = !OLD_HOST ? 'set EM_TEST_OLD519 (a 5.19 source directory with build/linux/eightmax beside it) or EM_TEST_OLD519_HOST' : !fs.existsSync(OLD_HOST) ? '5.19 host not found: ' + OLD_HOST : false;
async function json(r) { const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) { /* not JSON */ } return { status: r.status, j, t }; }
async function ok(api, route, body) { const r = await json(await api(route, body)); assert.equal(r.status, 200, route + ': ' + r.t); return r.j; }
async function hostSolve(api, cfg, maxIter, target) {
  const meta = await ok(api, 'build', cfg);
  await ok(api, 'solve', { maxIter, target, power: 0 });
  let st; do { await new Promise(r => setTimeout(r, 40)); st = await ok(api, 'status'); } while (!(st.done && !st.running));
  assert.equal(st.error, null);
  return { meta, st };
}

test('5.20 HU: engineCfg forwards rake only when present; unraked results carry no raked field', () => {
  const plain = EM.postflopEngineCfg(riverSpot(null)), raked = EM.postflopEngineCfg(riverSpot({ rate: 0.05, cap: 1 }));
  assert.ok(!('rake' in plain), 'an unraked engine cfg has no rake key');
  assert.deepEqual(Object.keys(raked), Object.keys(plain).concat(['rake'])); assert.deepEqual(raked.rake, { rate: 0.05, cap: 1 });
  const g = game(riverSpot(null), 'js'); g.iterate(20); const e = g.exploitability();
  assert.deepEqual(Object.keys(e), ['chips', 'pct', 'br']);
  const h = game(riverSpot({ rate: 0.05 }), 'js'); h.iterate(20); const f = h.exploitability();
  assert.equal(f.raked, true); assert.ok(f.pct >= -1e-9, 'NashConv is not negative');
});

for (const mode of ['js', 'simd', 'scalar']) {
  test(`5.20 HU: closed-form river spot with rake, ${mode} core (design section 7, plan C1(d))`, async () => {
    for (const c of CASES) {
      const g = game(riverSpot(c.rake), mode);
      const ex = solveTo(g, 2000, 0.01);
      const f = await closedFormFreqs((p) => g.nodeInfo(p, { ev: false, equity: false }), Array.from(g.combos[1]));
      assert.ok(f.value > 0.995, `${c.name}: AA bets (${f.value})`);
      assert.ok(Math.abs(f.call - c.call) <= 0.015, `${c.name}: call ${f.call} vs ${c.call} (${g.iterations} it, ${ex.pct}%)`);
      assert.ok(Math.abs(f.bluff - c.bluff) <= 0.015, `${c.name}: bluff ${f.bluff} vs ${c.bluff} (${g.iterations} it, ${ex.pct}%)`);
      assert.equal(!!ex.raked, !!c.rake);
    }
  });
}

test('5.20 HU: the JS core and both WebAssembly cores read one rake array; terminal rakes follow section 4', (t) => {
  for (const rake of [{ rate: 0.05, cap: 1 }, { rate: 0.25 }]) {
    const cfg = turnSpot(rake), gj = game(cfg, 'js'), gs = game(cfg, 'simd'), gc = game(cfg, 'scalar');
    const rk = gj._internal.RK;
    assert.ok(rk instanceof Float32Array && rk.length === gj.stats.nodes);
    for (const g of [gs, gc]) { g.iterate(1); assert.equal(Buffer.from(g._internal.RK.buffer).toString('hex'), Buffer.from(rk.buffer).toString('hex')); assert.equal(Buffer.from(g._internal.coreRK().buffer).toString('hex'), Buffer.from(rk.buffer).toString('hex'), 'the array inside wasm memory'); }
    // every terminal of the tree (both streets): fold T = P0 + 2 min(c0, c1), showdown / all-in T = P0 + c0 + c1;
    // R = min(cap, rate T), rounded once; decision and chance nodes carry 0
    const I = gj._internal, want = (ty, c0, c1) => { const T = ty === 2 ? 6 + 2 * Math.min(c0, c1) : 6 + c0 + c1; const R = rake.rate * T; return rake.cap != null && R > rake.cap ? rake.cap : R; };
    assert.ok(I.TY.length === rk.length);
    const n = [0, 0, 0]; let capped = 0;
    for (let i = 0; i < I.TY.length; i++) {
      if (I.TY[i] < 2) { assert.equal(rk[i], 0); continue; }
      const w = want(I.TY[i], I.NC0[i], I.NC1[i]); if (w === rake.cap) capped++;
      assert.equal(rk[i], Math.fround(w), 'node ' + i); n[I.ST[i]]++;
    }
    assert.equal(n[0] + n[1] + n[2], gj.stats.terminals);
    assert.ok(n[1] > 5 && n[2] > 5 && (rake.cap == null || capped > 0), `terminals by street ${n}, ${capped} capped`);
    // nodeInfo reports that rake on both streets: every action, and three cards at each chance node
    const seen = [0, 0, 0];
    (function walk(p) {
      const info = gj.nodeInfo(p, { ev: false, equity: false });
      if (info.type === 'fold' || info.type === 'showdown' || info.type === 'allin') { assert.equal(info.rake, Math.fround(want(['fold', 'showdown', 'allin'].indexOf(info.type) + 2, info.c[0], info.c[1])), String(p)); seen[info.street]++; return; }
      assert.ok(!('rake' in info));
      if (info.type === 'chance') { for (const c of [info.cards[0], info.cards[17], info.cards[info.cards.length - 1]]) walk(p.concat([c])); return; }
      info.actions.forEach((a, k) => walk(p.concat([k])));
    })([]);
    assert.ok(seen[1] > 5 && seen[2] > 5, 'nodeInfo terminals by street ' + seen);
    t.diagnostic(`${JSON.stringify(rake)}: ${n[1]} turn and ${n[2]} river terminals (${capped} capped); nodeInfo ${seen[1]} and ${seen[2]}`);
  }
  // no rake: no array, terminals carry no rake
  const g = game(turnSpot(null), 'js'); assert.equal(g._internal.RK, null);
});

test('5.20 HU: a raked spot through the worker path equals PostflopGame called directly, bit for bit (plan C1(g))', async () => {
  for (const engine of ['js', undefined]) {
    const app = { ...turnSpot({ rate: 0.05, cap: 1 }), engine };
    delete app.gpu; delete app.compress;
    // the worker: post-build (engineCfg) then post-solve to maxIter (a target it cannot reach), then two nodes
    const self = { onmessage: null, posted: [], postMessage(m) { this.posted.push(m); if (this.waiter && m.id === this.waiter.id && (m.type === 'result' || m.type === 'error')) { const w = this.waiter; this.waiter = null; w.done(m); } } };
    EM.workerMain(self);
    let id = 0;
    const call = (type, payload) => new Promise((done) => { self.waiter = { id: ++id, done }; self.onmessage({ data: { type, id, ...payload } }); });
    const b = await call('post-build', { cfg: app }); assert.equal(b.type, 'result', JSON.stringify(b));
    const s = await call('post-solve', { target: 1e-9, maxIter: 40 }); assert.equal(s.type, 'result', JSON.stringify(s));
    assert.equal(s.result.it, 40); assert.equal(s.result.raked, true);
    assert.equal(s.result.note, 'raked game: target not reached; no convergence guarantee');
    const root = (await call('post-node', { path: [] })).result, deep = (await call('post-node', { path: [0, 1] })).result;
    // direct: a hand-written engine cfg (sizes parsed by hand)
    const P = (x, r) => EM.parseSizes(x, r);
    const direct = EM.PostflopGame({ board: app.board.slice(), pot: 6, stack: 40, maxBets: 3, forceAllin: 0.2, reraise: 'allin', iso: 1, engine,
      ranges: [Float32Array.from(app.ranges[0]), Float32Array.from(app.ranges[1])],
      sizes: { bet: FAST.bet.map(r => r.map(x => P(x, false))), raise: FAST.raise.map(r => r.map(x => P(x, true))), donk: FAST.donk.map(x => P(x, false)) },
      rake: { rate: 0.05, cap: 1 } });
    direct.iterate(40);
    const e = direct.exploitability();
    assert.equal(dbl(s.result.ex), dbl(e.pct), 'exploitability bits'); assert.equal(dbl(s.result.chips), dbl(e.chips));
    assert.equal(bitsOf(root.strategy), bitsOf(direct.nodeInfo([]).strategy), 'root strategy bits');
    assert.equal(bitsOf(deep.strategy), bitsOf(direct.nodeInfo([0, 1]).strategy), 'deeper strategy bits');
    assert.equal(bitsOf(root.ev[0]), bitsOf(direct.nodeInfo([]).ev[0]), 'root EV bits');
    // a raked solve that stops at maxIter above its target says so
    const s2 = await call('post-solve', { target: 1e-9, maxIter: 41 });
    assert.equal(s2.result.note, 'raked game: target not reached; no convergence guarantee');
    // a raked solve that reaches its target says nothing (a fresh build; 5% of the pot)
    assert.equal((await call('post-build', { cfg: app })).type, 'result');
    const s3 = await call('post-solve', { target: 5, maxIter: 2000 });
    assert.equal(s3.type, 'result'); assert.equal(s3.result.raked, true);
    assert.ok(s3.result.it < 2000 && s3.result.ex <= 5 && !s3.result.stopped, JSON.stringify(s3.result));
    assert.ok(!('note' in s3.result), JSON.stringify(s3.result));
  }
});

test('5.20 HU: ICM + rake and bad rakes are refused (JS core)', () => {
  const icm = { x0: 0, dx: 1, b0: 10, u0: Array.from({ length: 31 }, (_, i) => Math.sqrt(i / 30)), u1: Array.from({ length: 31 }, (_, i) => 1 - Math.sqrt(i / 30)) };
  assert.throws(() => game({ ...riverSpot({ rate: 0.05 }), icm }, 'js'), /^Error: rake cannot be combined with a tournament payoff \(icm\)$/);
  for (const [rake, re] of [[{ rate: 0 }, /rake\.rate must be above 0 and at most 0\.25/], [{ rate: 0.26 }, /rake\.rate must be above 0 and at most 0\.25/], [{ rate: '0.05' }, /rake\.rate must be above 0/],
    [{ rate: 0.05, cap: 0 }, /rake\.cap must be a positive number of bb/], [{ rate: 0.05, cap: -1 }, /rake\.cap must be a positive number/], [[0.05], /rake must be an object/]])
    assert.throws(() => game(riverSpot(rake), 'js'), re, JSON.stringify(rake));
  // a falsy non-object rake is refused as in cfg.c (only null or absent means no rake); engineCfg forwards it
  for (const rake of [0, false, ''])
    assert.throws(() => game({ ...riverSpot(null), rake }, 'js'), /^Error: rake must be an object \{"rate": r, "cap": c\} \(cap optional\)$/, JSON.stringify(rake));
  assert.ok(!('rake' in EM.postflopEngineCfg({ ...riverSpot(null), rake: null })), 'rake null: no rake key');
});

test('5.20 HU: closed-form river spot with rake on the native host; terminal rakes within 1e-6 P0 of the JS ones', { skip: hostSkip }, async (t) => {
  await withHost(home(t), {}, async (api) => {
    for (const c of CASES) {
      const { meta, st } = await hostSolve(api, riverSpot(c.rake), 2000, 0.01);
      const f = await closedFormFreqs((p) => ok(api, 'node', { path: p }), meta.combos[1]);
      assert.ok(f.value > 0.995, `${c.name}: AA bets`);
      assert.ok(Math.abs(f.call - c.call) <= 0.015, `${c.name}: call ${f.call} vs ${c.call} (${st.it} it, ${st.ex}%)`);
      assert.ok(Math.abs(f.bluff - c.bluff) <= 0.015, `${c.name}: bluff ${f.bluff} vs ${c.bluff} (${st.it} it, ${st.ex}%)`);
      assert.equal(st.raked === true, !!c.rake, 'status raked only when raked');
      if (!c.rake) assert.ok(!('raked' in st) && !('note' in st));
    }
    // terminal rakes, native against JS (river spot: showdowns and folds; turn spot: every turn terminal and the river
    // terminals after two cards at each turn/river chance node, the first and the last the JS core offers)
    for (const cfg of [riverSpot({ rate: 0.25, cap: 5 }), turnSpot({ rate: 0.05, cap: 1 })]) {
      await hostSolve(api, cfg, 3, 0);
      const gj = game(cfg, 'js'), n = [0, 0, 0];
      const walk = async (p) => {
        const a = gj.nodeInfo(p, { ev: false, equity: false });
        if (a.type === 'player') { for (let k = 0; k < a.actions.length; k++) await walk(p.concat([k])); return; }
        if (a.type === 'chance') { for (const c of [a.cards[0], a.cards[a.cards.length - 1]]) await walk(p.concat([c])); return; }
        const b = await ok(api, 'node', { path: p });
        assert.equal(b.type, a.type); assert.equal(b.street, a.street);
        assert.ok(Math.abs(b.rake - a.rake) <= 1e-6 * cfg.pot + 5e-8, `${p}: native ${b.rake} JS ${a.rake}`); n[a.street]++;
      };
      await walk([]);
      if (cfg.board.length === 5) assert.ok(n[2] >= 3, n + ' terminals compared');
      else assert.ok(n[1] >= 5 && n[2] >= 20, 'terminals compared by street ' + n);
      t.diagnostic(`native against JS: terminal rakes compared by street ${n}`);
    }
  });
});

test('5.20 HU: the native raked-game note: at maxIter above the target, and not when the target is reached or unraked', { skip: hostSkip }, async (t) => {
  await withHost(home(t), {}, async (api) => {
    const raked = turnSpot({ rate: 0.05, cap: 1 });
    const a = (await hostSolve(api, raked, 40, 1e-9)).st;
    assert.equal(a.it, 40); assert.equal(a.raked, true); assert.equal(a.note, 'raked game: target not reached; no convergence guarantee');
    const b = (await hostSolve(api, raked, 2000, 5)).st;
    assert.equal(b.raked, true); assert.ok(b.it < 2000 && b.ex <= 5 && !b.stopped, JSON.stringify(b));
    assert.ok(!('note' in b), JSON.stringify(b));
    const c = (await hostSolve(api, turnSpot(null), 40, 1e-9)).st;
    assert.equal(c.it, 40); assert.ok(!('raked' in c) && !('note' in c), JSON.stringify(c));
  });
});

// 5.25 (release-5.25/plan-5.25.json, item 1): C1(d) by the agreement rules of 5.21 (A1-A3, CONVERGENCE-5.21.md
// section 3). The check of 5.20 compared |native - JS| with and without rake after 100 iterations; both differences are
// regret matching breaking exact ties by rounding (5.21, section 3.2), so it measured noise and failed intermittently.
// Plain spot (two-player zero-sum): A1 the intervals [-BR1, BR0] of the two cores intersect; A2 each core's own figure
// is within 1e-3 points of the double evaluation of its stored strategy (native: plus 1e-4, /api/status prints 4
// decimals); A3 both below 0.5 points at 1,000 iterations. Raked spot (not constant-sum: A1 is no theorem there): A1r
// each player's best-response value is at least its policy value (any game), then A2 and A3.
const C1D_TOL = 1e-9 * 6;   // 1e-9 x P0 (pot 6)
function c1dRules(label, raked, js, nat) {
  const fails = [];
  for (const [core, d] of [['js', js.dbl], ['native', nat.dbl]]) {
    if (raked) for (let p = 0; p < 2; p++) if (!(d.br[p] >= d.v[p] - C1D_TOL)) fails.push(`${label} A1r ${core} player ${p}: br ${d.br[p]} < v ${d.v[p]}`);
  }
  if (!raked) {
    const [a0, a1] = js.dbl.interval, [b0, b1] = nat.dbl.interval;
    if (!(Math.max(a0, b0) <= Math.min(a1, b1) + C1D_TOL)) fails.push(`${label} A1: intervals [${a0}, ${a1}] and [${b0}, ${b1}] do not intersect`);
  }
  if (!(Math.abs(js.own - js.dbl.pct) <= 1e-3)) fails.push(`${label} A2 js: own ${js.own} double ${js.dbl.pct}`);
  if (!(Math.abs(nat.own - nat.dbl.pct) <= 1e-3 + 1e-4)) fails.push(`${label} A2 native: own ${nat.own} double ${nat.dbl.pct}`);
  return fails;
}
test('5.25 C1(d): the agreement rules reject a disagreement (disjoint intervals, own figure off, best response below policy)', () => {
  const okD = { pct: 0.2, interval: [0.21, 0.22], br: [0.22, -0.21], v: [0.21, -0.22] };
  assert.deepEqual(c1dRules('x', false, { own: 0.2, dbl: okD }, { own: 0.2, dbl: okD }), []);
  assert.equal(c1dRules('x', false, { own: 0.2, dbl: okD }, { own: 0.2, dbl: { ...okD, interval: [0.23, 0.24] } }).length, 1, 'A1');
  assert.equal(c1dRules('x', false, { own: 0.2, dbl: okD }, { own: 0.2012, dbl: okD }).length, 1, 'A2 native');
  assert.equal(c1dRules('x', true, { own: 0.2, dbl: { ...okD, br: [0.2, 0], v: [0.21, 0] } }, { own: 0.2, dbl: okD }).length, 1, 'A1r');
  assert.deepEqual(c1dRules('x', true, { own: 0.2, dbl: okD }, { own: 0.2, dbl: { ...okD, interval: [0.5, 0.6] } }), [], 'no A1 with rake');
});
test('5.20 HU: native against the JS core by the agreement rules A1-A3 (plan C1(d) as replaced in 5.25, one turn spot, with and without rake)', { skip: hostSkip, timeout: 600000 }, async (t) => {
  const fails = [], seen = {};
  await withHost(home(t), {}, async (api) => {
    for (const rake of [null, { rate: 0.05, cap: 1 }]) {
      const raked = !!rake, cfg = turnSpot(rake), g = game(cfg, 'js');
      for (const it of [100, 1000]) {
        const { st } = await hostSolve(api, cfg, it, 0); assert.equal(st.it, it);
        const c = await api('check64', {}); const cb = await json(c); assert.equal(cb.status, 200, cb.t);
        const nd = cb.j.double; assert.equal(cb.j.iterations, it); assert.equal(cb.j.zeroSum, !raked);
        g.iterate(it - g.iterations); const own = g.exploitability(), jd = g.check64();
        const js = { own: own.pct, dbl: jd }, nat = { own: st.ex, dbl: nd }, label = `${raked ? 'raked' : 'plain'} ${it}`;
        fails.push(...c1dRules(label, raked, js, nat));
        if (it === 1000) for (const [core, d] of [['js', jd], ['native', nd]]) if (!(d.pct < 0.5)) fails.push(`${label} A3 ${core}: ${d.pct} points`);
        seen[label] = { js: jd.pct, native: nd.pct, nativeOwn: st.ex, jsInterval: jd.interval || null, nativeInterval: nd.interval || null };
      }
    }
  });
  t.diagnostic(JSON.stringify(seen));
  assert.deepEqual(fails, []);
});

// 5.37: c1d520 runs twice with the native host (WINDOWS-REGRESSION-FIXES-5.37.md #6): with the host's automatic core
// (Linux gen; Windows avx2 on an AVX2+FMA processor, else sse) and with EIGHTMAX_HU_CORE=gen. The bound of the tool is
// the same in both runs (unchanged). With gen the native figures must also equal the Linux gen record of 5.20
// (validation/5.20/c1d/c1d520.json, unchanged through 5.36) bit for bit, on every platform.
async function c1d520Run(t, huCore) {
  const out = path.join(home(t), 'c1d.json'), exe = hostSkip ? null : hostExe();
  if (!exe) t.diagnostic('no native host: ' + hostSkip);
  const args = [path.join(__dirname, '../tools/c1d520.js'), '--presets', 'Ks7d2c', '--out', out].concat(exe ? ['--host', exe] : ['--no-native']).concat(exe && huCore ? ['--hu-core', huCore] : []);
  const r = await new Promise((resolve) => require('node:child_process').execFile(process.execPath, args, { maxBuffer: 1 << 26 }, (e, so, se) => resolve({ code: e ? e.code : 0, se })));
  const rep = JSON.parse(fs.readFileSync(out, 'utf8')), kinds = (re) => rep.checks.filter(c => re.test(c.name)).length;
  for (const c of rep.checks.filter(c => !c.passed)) t.diagnostic('FAILED ' + c.name);
  if (exe) t.diagnostic('host core ' + (rep.hostInfo && rep.hostInfo.engine) + ' (asked: ' + (huCore || 'nothing, the automatic choice') + '); native ' + JSON.stringify(rep.spots.Ks7d2c.native));
  return { r, rep, kinds, exe };
}
function c1d520Checks(t, { r, rep, kinds, exe }) {
  assert.equal(r.code, 0, r.se.split('\n').filter(l => /^FAILED/.test(l)).join('\n'));
  assert.equal(rep.passed, true); assert.equal(rep.failed, 0);
  assert.equal(kinds(/read one rake array/), 1); assert.equal(kinds(/root values of the uniform strategy/), 12);
  assert.equal(kinds(/^Ks7d2c (js|simd)\/(simd|scalar): exploitability after 100/), 3); assert.equal(kinds(/^closed form, (js|simd|scalar),/), 9);
  if (exe) { assert.equal(kinds(/^Ks7d2c native\/js: exploitability after 100/), 1); assert.equal(kinds(/^closed form, native,/), 3); }
  t.diagnostic(`${rep.count} checks in ${rep.seconds} s`);
}
// the automatic core of this machine, as the 5.37 programs choose it (em_hu_host_core): Linux gen; Windows avx2 on an
// AVX2+FMA processor, else sse. mwcli reports the same function's choice as capabilities.huSolver.autoCore.
function autoCoreExpected() {
  if (process.platform !== 'win32') return { one: 'gen' };
  const m = process.env.EM_TEST_MWCLI;
  if (m) return { one: JSON.parse(require('node:child_process').execFileSync(m, ['--capabilities'], { encoding: 'utf8' })).huSolver.autoCore };
  return { any: ['avx2', 'sse'] };
}
test('5.20 HU: tools/c1d520.js, plan C1(d), on the first preset (Ks7d2c): every check passes', { timeout: 1800000 }, async (t) => {
  // 5.37 review: the automatic core is asked for explicitly (EIGHTMAX_HU_CORE=auto), so an EIGHTMAX_HU_CORE in the
  // runner's environment cannot turn this run into another core, and the core that ran is checked before the bound.
  const run = await c1d520Run(t, 'auto');
  if (run.exe) {
    const want = autoCoreExpected(), got = run.rep.hostInfo && run.rep.hostInfo.engine;
    if (want.one) assert.equal(got, want.one, 'the host ran the automatic core'); else assert.ok(want.any.includes(got), 'the host ran an automatic core: ' + got);
  }
  c1d520Checks(t, run);   // the host's automatic core, judged by the unchanged bound
});
test('5.37 HU: tools/c1d520.js on Ks7d2c with EIGHTMAX_HU_CORE=gen: every check passes, and the native figures are the Linux gen record bit for bit', { skip: hostSkip, timeout: 1800000 }, async (t) => {
  const run = await c1d520Run(t, 'gen'), rec = JSON.parse(fs.readFileSync(path.join(__dirname, '../../validation/5.20/c1d/c1d520.json'), 'utf8'));
  assert.equal(run.rep.hostInfo.engine, 'gen', 'the host ran the gen core');
  const bitsOf = (x) => { const b = Buffer.alloc(8); b.writeDoubleBE(x); return b.toString('hex'); }, nat = run.rep.spots.Ks7d2c.native, want = rec.spots.Ks7d2c.native;
  for (const kind of ['plain', 'raked']) assert.equal(bitsOf(nat[kind].ex), bitsOf(want[kind].ex), kind + ': ' + nat[kind].ex + ' vs the Linux record ' + want[kind].ex);
  c1d520Checks(t, run);
});

test('5.20 HU: EM8SOL3 save, load and re-solve keep the rake; mixed files are refused; 5.19 refuses EM8SOL3', { skip: hostSkip }, async (t) => {
  const h = home(t);
  let rakedFile, plainFile;
  // one thread: the pool's per-thread partial sums depend on the scheduling, so bit comparisons need one
  await withHost(h, { EIGHTMAX_THREADS: '1' }, async (api) => {
    const raked = turnSpot({ rate: 0.05, cap: 1 });
    const a = await hostSolve(api, raked, 60, 0);
    const nodeA = await ok(api, 'node', { path: [0] });
    const sv = await ok(api, 'save', { name: 'raked' }); rakedFile = sv.file;
    assert.equal(fs.readFileSync(rakedFile).subarray(0, 8).toString('latin1'), 'EM8SOL3\0');
    await hostSolve(api, turnSpot(null), 20, 0);
    plainFile = (await ok(api, 'save', { name: 'plain' })).file;
    assert.equal(fs.readFileSync(plainFile).subarray(0, 8).toString('latin1'), 'EM8SOL2\0');
    // load: the cfg brings the rake back; the saved general-sum number is the solve's
    const l = await ok(api, 'load', { name: 'raked' });
    assert.deepEqual(l.cfg.rake, { rate: 0.05, cap: 1 }); assert.equal(l.it, 60); assert.equal(l.ex, a.st.ex);
    const st = await ok(api, 'status'); assert.equal(st.raked, true);
    // re-solve from the loaded cfg (the app's Re-solve: build from the loaded settings) reproduces the solve
    const b = await hostSolve(api, l.cfg, 60, 0);
    assert.equal(b.st.ex, a.st.ex); assert.deepEqual((await ok(api, 'node', { path: [0] })).strategy, nodeA.strategy);
    // a raked cfg inside EM8SOL2 and an EM8SOL3 without rake are refused
    const dir = path.dirname(rakedFile), swap = (src, name, magic) => { const x = fs.readFileSync(src); Buffer.from(magic, 'latin1').copy(x, 0); fs.writeFileSync(path.join(dir, name + '.em8'), x); };
    swap(rakedFile, 'raked-as-2', 'EM8SOL2'); swap(plainFile, 'plain-as-3', 'EM8SOL3');
    const r2 = await json(await api('load', { name: 'raked-as-2' })), r3 = await json(await api('load', { name: 'plain-as-3' }));
    assert.equal(r2.status, 400); assert.match(r2.t, /a raked solution must be an EM8SOL3 file/);
    assert.equal(r3.status, 400); assert.match(r3.t, /an EM8SOL3 file needs a rake in its settings/);
  });
  // the 5.19 host: an EM8SOL3 save is not a solution file; its EM8SOL2 twin from 5.20 loads (skipped, not passed, without it)
  await t.test('the 5.19 host refuses the EM8SOL3 save and loads the EM8SOL2 one', { skip: oldSkip }, async () => {
    const old = process.env.EM_TEST_HOST; process.env.EM_TEST_HOST = OLD_HOST;
    try {
      await withHost(h, {}, async (api) => {
        const r = await json(await api('load', { name: 'raked' }));
        assert.equal(r.status, 400); assert.match(r.t, /Not an EightMax solution file/);
        const p = await json(await api('load', { name: 'plain' }));
        assert.equal(p.status, 200, p.t);
      });
    } finally { if (old === undefined) delete process.env.EM_TEST_HOST; else process.env.EM_TEST_HOST = old; }
  });
});

test('5.20 HU: with an emulated GPU, a raked solve with the GPU box on equals the same solve with it off', { skip: hostSkip }, async (t) => {
  await withHost(home(t), { EIGHTMAX_GPU: 'emu:8x2', EIGHTMAX_THREADS: '1' }, async (api) => {
    const info = await ok(api, 'info'); assert.equal(info.gpu.available, true, JSON.stringify(info.gpu));
    const out = [];
    for (const gpu of [1, 0]) {
      const { st } = await hostSolve(api, turnSpot({ rate: 0.05, cap: 1 }, { gpu }), 40, 0);
      assert.equal(st.gpu.on, false); assert.equal(st.gpu.why, 'rake is computed on the processor in 5.20');
      const file = (await ok(api, 'save', { name: 'gpu' + gpu })).file, x = fs.readFileSync(file), L = x.readUInt32LE(8);
      out.push({ ex: st.ex, chips: st.chips, root: (await ok(api, 'node', { path: [] })).strategy, body: x.subarray(12 + L).toString('hex') });
    }
    assert.deepEqual(out[0], out[1]);
  });
});

test('5.20 HU: the native host refuses ICM + rake and bad rakes with the JS messages', { skip: hostSkip }, async (t) => {
  await withHost(home(t), {}, async (api) => {
    const icm = { x0: 0, dx: 1, b0: 10, u0: Array.from({ length: 31 }, (_, i) => Math.sqrt(i / 30)), u1: Array.from({ length: 31 }, (_, i) => 1 - Math.sqrt(i / 30)) };
    for (const [cfg, re] of [[{ ...riverSpot({ rate: 0.05 }), icm }, /rake cannot be combined with a tournament payoff \(icm\)/],
      [riverSpot({ rate: 0 }), /rake\.rate must be above 0 and at most 0\.25/], [riverSpot({ rate: 0.26 }), /rake\.rate must be above 0 and at most 0\.25/],
      [riverSpot({ rate: 0.05, cap: 0 }), /rake\.cap must be a positive number of bb/], [{ ...riverSpot(null), rake: [0.05] }, /rake must be an object/],
      [{ ...riverSpot(null), rake: 0 }, /rake must be an object/], [{ ...riverSpot(null), rake: false }, /rake must be an object/], [{ ...riverSpot(null), rake: '' }, /rake must be an object/]]) {
      for (const route of ['build', 'estimate']) { const r = await json(await api(route, cfg)); assert.equal(r.status, 400, route); assert.match(r.t, re); }
    }
  });
});
