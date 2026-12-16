'use strict';
// EightMax 5.20, plan rule C1(d): the heads-up postflop solver with rake, core against core.
//
//   node c1d520.js --host <eightmax> [--presets Ks7d2c,Qh8s4d,...] [--out <file.json>]
//   node c1d520.js --no-native [--presets ...] [--out <file.json>]      (the JS core and the WebAssembly cores only)
//   --hu-core gen|avx2|auto   (5.37) the host's heads-up core, passed as EIGHTMAX_HU_CORE; without it the host chooses
//                             (auto: Linux gen, Windows avx2 on an AVX2+FMA processor, else sse). The report records the
//                             core the host ran (/api/info engine). The checks and their bounds do not depend on it.
//
// Spots: the four app presets Ks7d2c, Qh8s4d, Jc9c3h, Td6s5s with tree fast and the ranges of tools/hu520_bits.js
// (pot 6, stack 40, maxBets 3, all-in re-raises, forceAllin 0.2, suit isomorphism on), each with rake
// {rate 0.05, cap 1} and without. For each pair of the JS core, wasm-simd and wasm-scalar:
//   rake array      the three cores read one array: the bits of each core's RK and of the array inside wasm memory
//   root values     evalRoot of the uniform strategy (no iteration yet), both players, against a uniform opponent
//                   and against the opponent's range, per hand: evalRoot sums a hand's chips over the opponent's
//                   hands, so each hand's value is divided by its compatible opponent weight (the hand's value per
//                   opponent hand, in chips); max over hands |raked A - raked B| <= 2 x (max over hands
//                   |unraked A - unraked B|) + 1e-6 P0. The undivided differences are reported too ("sums").
//   exploitability  after 100 iterations: |raked A - raked B| <= 2 |unraked A - unraked B| + 1e-4 points
// Native (the host, one thread, GPU off) against the JS core: the exploitability after 100 iterations with the same
// bound; the full double is read from the saved solution (EM8SOL2/EM8SOL3: magic, L, settings, iso, dataSize, nodes,
// iterations, exploitability), and it must round to the 4 decimals /api/status prints.
// The proven case: the river spot of tools/test_native_host.js (pot 10, stack 10, one 100% bet, QQ against AA and KT)
// with rake 25% and no cap, 25% capped at 5 bb, and none: every core's (and native's) call frequency and KT bluff
// frequency within 0.015 of the closed form (design section 7) after 2,000 iterations or 0.01% of the pot.
// The unraked spots are checked against the 5.19 recording of B0(d) (validation/5.20/b0d/js-519.json, 60 JS
// iterations) when it is present, so the ranges are those of hu520_bits.js.
// Prints one line per check on stderr; writes the JSON report (stdout, or --out); exit 0 when every check passes.
const path = require('path'), fs = require('fs'), os = require('os'), net = require('net'), { spawn } = require('child_process');
process.env.EXTRA_LIBS = 'lib_wasm.js,lib_postflop.js';
const EM = require('./loadlib');

const ITER = 100, P0 = 6, RAKE = { rate: 0.05, cap: 1 }, MODES = ['js', 'simd', 'scalar'];
const PRESETS = ['Ks7d2c', 'Qh8s4d', 'Jc9c3h', 'Td6s5s'];
const R = '23456789TJQKA', S = 'cdhs', card = (t) => 4 * R.indexOf(t[0]) + S.indexOf(t[1]);
const bits = (x) => { const b = Buffer.alloc(8); b.writeDoubleBE(x); return b.toString('hex'); };
const hex = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('hex');

// the ranges and the tree "fast" of tools/hu520_bits.js
function range(seed, board) {
  let x = seed >>> 0; const rnd = () => { x = (x + 0x6D2B79F5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const w = new Array(1326).fill(0); let k = 0;
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++, k++) if (!board.includes(a) && !board.includes(b) && rnd() < 0.015) w[k] = Math.round((0.2 + 0.8 * rnd()) * 1000) / 1000;
  return w;
}
const FAST = { bet: [['', '33'], ['75', '75'], ['75', '75']], raise: [['a', 'a'], ['a', 'a'], ['a', 'a']], donk: ['', '', ''] };
function presetCfg(name, rake) {
  const board = [0, 2, 4].map(i => card(name.slice(i, i + 2))), seed = 101 + PRESETS.indexOf(name);
  return { board, pot: P0, stack: 40, maxBets: 3, reraise: 'allin', forceAllin: 0.2, ranges: [range(seed * 2, board), range(seed * 2 + 1, board)],
    sizes: { bet: FAST.bet.map(r => r.slice()), raise: FAST.raise.map(r => r.slice()), donk: FAST.donk.slice() }, iso: 1, ...(rake ? { rake } : {}) };
}
// the closed-form river spot (the app's form), rake {rate, cap?} or null
function handId(t) { let a = card(t.slice(0, 2)), b = card(t.slice(2, 4)); if (a > b) [a, b] = [b, a]; return a * (103 - a) / 2 + b - a - 1; }
const weights = (hs) => { const w = Array(1326).fill(0); for (const h of hs) w[handId(h)] = 1; return w; };
const riverSpot = (rake) => ({ board: ['2c', '4d', '7h', '9s', 'Jc'].map(card), pot: 10, stack: 10, ranges: [weights(['QhQd']), weights(['AsAd', 'KsTh'])],
  sizes: { bet: [['', ''], ['', ''], ['', '100']], raise: [['', ''], ['', ''], ['', '']] }, compress: 0, iso: 0, gpu: 0, forceAllin: 0, maxBets: 1, ...(rake ? { rake } : {}) });
const CASES = [
  { name: 'rake 25%, no cap', rake: { rate: 0.25 }, call: 0.428571, bluff: 0.8 },
  { name: 'rake 25% capped at 5 bb', rake: { rate: 0.25, cap: 5 }, call: 0.428571, bluff: 0.666667 },
  { name: 'no rake', rake: null, call: 0.5, bluff: 0.5 }
];

const MODS = {};
function game(cfg, mode) {
  const ec = EM.postflopEngineCfg({ ...cfg, engine: mode === 'js' ? 'js' : undefined });
  if (cfg.compress != null) ec.compress = cfg.compress;
  if (mode !== 'js') {
    if (!MODS[mode]) MODS[mode] = new WebAssembly.Module(Buffer.from(mode === 'simd' ? EM.PF_WASM_B64 : EM.PF_WASM_SCALAR_B64, 'base64'));
    EM._pfModule = MODS[mode]; EM._pfKind = mode === 'simd' ? 'wasm-simd' : 'wasm';
  }
  const g = EM.PostflopGame(ec), want = { js: 'js', simd: 'wasm-simd', scalar: 'wasm' }[mode];
  if (g.engine.replace('-16bit', '') !== want) throw new Error(`core ${mode}: engine ${g.engine}, expected ${want}`);
  return g;
}
async function closedFormFreqs(node, combosIP) {
  const ip = await node([0]), oop = await node([0, 1]);
  const kt = combosIP.indexOf(handId('KsTh')), aa = combosIP.indexOf(handId('AsAd')), nq = combosIP.length;
  if (ip.actions.length !== 2 || oop.actions.length !== 2) throw new Error('the river spot has two actions at both nodes');
  return { bluff: ip.strategy[nq + kt], value: ip.strategy[nq + aa], call: oop.strategy[1] };
}

const checks = [];
function check(name, passed, detail) { checks.push({ name, passed: !!passed, ...detail }); console.error((passed ? 'ok      ' : 'FAILED  ') + name + (passed ? '' : '  ' + JSON.stringify(detail).slice(0, 400))); }
const maxDiff = (a, b, w) => { let m = 0; for (let i = 0; i < a.length; i++) { if (w && !(w[i] > 0)) continue; const d = Math.abs(a[i] - b[i]) / (w ? w[i] : 1); if (!(d <= m)) m = d; } return m; };   // NaN propagates
// the opponent weight compatible with each hand of player p (no shared card)
function compatMass(g, p, ro) {
  const o = 1 - p, C1 = EM.C1, C2 = EM.C2;
  return Array.from(g.combos[p], (gi) => { const a = C1[gi], b = C2[gi]; let m = 0; g.combos[o].forEach((gj, y) => { const c = C1[gj], d = C2[gj]; if (c !== a && c !== b && d !== a && d !== b) m += ro[y]; }); return m; });
}

// one core on one spot: the rake array, the root values of the uniform strategy, the exploitability after ITER
function runCore(cfg, mode) {
  const g = game(cfg, mode), out = { mode, engine: g.engine };
  if (cfg.rake) { out.rk = hex(g._internal.RK); out.coreRk = hex(g._internal.coreRK()); }
  else out.noRk = g._internal.RK === null && g._internal.coreRK() == null;
  out.root = {}; out.mass = {};
  for (const [kind, opp] of [['uniform', (p) => new Float64Array(g.combos[1 - p].length).fill(1)], ['range', (p) => Float64Array.from(g.combos[1 - p], (c) => cfg.ranges[1 - p][c])]]) {
    out.root[kind] = [0, 1].map(p => Array.from(g.evalRoot(p, opp(p), new Float64Array(g.combos[p].length))));
    out.mass[kind] = [0, 1].map(p => compatMass(g, p, opp(p)));
  }
  g.iterate(ITER);
  const e = g.exploitability();
  out.it = g.iterations; out.ex = e.pct; out.raked = !!e.raked;
  return out;
}

async function withHost(exe, fn, huCore) {
  const port = await new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'c1d520-'));
  const child = spawn(exe, ['--no-browser', '--port=' + port], { env: { ...process.env, EIGHTMAX_GPU: 'off', EIGHTMAX_THREADS: '1', HOME: home, USERPROFILE: home, ...(huCore ? { EIGHTMAX_HU_CORE: huCore } : {}) }, stdio: 'ignore' });
  const api = async (route, body) => {
    const r = await fetch(`http://127.0.0.1:${port}/api/${route}`, body === undefined ? {} : { method: 'POST', headers: { 'X-EightMax': '1' }, body: JSON.stringify(body) });
    const t = await r.text(); if (r.status !== 200) throw new Error(route + ' ' + r.status + ' ' + t); return JSON.parse(t);
  };
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  try {
    for (let i = 0; ; i++) { try { await api('info'); break; } catch (e) { if (i === 200) throw new Error('host startup failed: ' + e.message); await sleep(50); } }
    const solve = async (cfg, maxIter, target) => {
      const meta = await api('build', cfg); await api('solve', { maxIter, target, power: 0 });
      let st; do { await sleep(30); st = await api('status'); } while (!(st.done && !st.running));
      if (st.error) throw new Error('native solve: ' + st.error);
      return { meta, st };
    };
    return await fn(api, solve);
  } finally { child.kill('SIGTERM'); fs.rmSync(home, { recursive: true, force: true }); }
}

async function main() {
  const a = process.argv.slice(2), opt = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  const host = opt('--host'), noNative = a.includes('--no-native'), outFile = opt('--out'), huCore = opt('--hu-core');
  if (huCore !== undefined && !['gen', 'avx2', 'auto'].includes(huCore)) { console.error('--hu-core must be gen, avx2 or auto'); process.exit(2); }
  const presets = opt('--presets') ? opt('--presets').split(',') : PRESETS;
  if (!host && !noNative) { console.error('usage: node c1d520.js --host <eightmax> | --no-native [--presets Ks7d2c,...] [--out <file.json>]'); process.exit(2); }
  if (presets.some(p => !PRESETS.includes(p))) { console.error('presets: ' + PRESETS.join(', ')); process.exit(2); }
  const t0 = Date.now(), report = { tool: 'c1d520', rule: 'C1(d)', rake: RAKE, iterations: ITER, presets, cores: MODES, native: host ? path.resolve(host) : null, huCoreAsked: huCore || null, spots: {}, closedForm: {} };
  // the 5.19 B0(d) recording of the JS core (ex bits after 60 iterations of the unraked spots)
  const b0d = path.join(__dirname, '../../validation/5.20/b0d/js-519.json'), rec = fs.existsSync(b0d) ? JSON.parse(fs.readFileSync(b0d, 'utf8')) : null;
  for (const name of presets) {
    const spot = report.spots[name] = { cores: {} };
    if (rec && rec.spots[name + '-fast']) {
      const g = game(presetCfg(name, null), 'js'); while (g.iterations < 60) g.iterate(10);
      check(`${name}: the unraked spot is the B0(d) spot of hu520_bits.js (JS ex bits after 60 iterations as recorded with 5.19)`, bits(g.exploitability().pct) === rec.spots[name + '-fast'].ex, { got: bits(g.exploitability().pct), recorded: rec.spots[name + '-fast'].ex });
    }
    const res = {};
    for (const mode of MODES) res[mode] = { plain: runCore(presetCfg(name, null), mode), raked: runCore(presetCfg(name, RAKE), mode) };
    for (const mode of MODES) spot.cores[mode] = { engine: res[mode].raked.engine, it: res[mode].raked.it, ex: { plain: res[mode].plain.ex, raked: res[mode].raked.ex } };
    // one rake array
    const rk = res.js.raked.rk;
    check(`${name}: the JS core, wasm-simd and wasm-scalar read one rake array (bits, the arrays inside wasm memory too); none without rake`,
      MODES.every(m => res[m].raked.rk === rk && res[m].raked.coreRk === rk) && MODES.every(m => res[m].plain.noRk) && rk.length > 0, { nodes: rk.length / 8 });
    for (const m of MODES) if (res[m].plain.raked || !res[m].raked.raked || res[m].raked.it !== ITER) check(`${name} ${m}: raked flag and iterations`, false, { plain: res[m].plain.raked, raked: res[m].raked.raked, it: res[m].raked.it });
    spot.pairs = {};
    for (const [A, B] of [['js', 'simd'], ['js', 'scalar'], ['simd', 'scalar']]) {
      const pr = spot.pairs[A + '-' + B] = { root: {} };
      for (const kind of ['uniform', 'range']) for (const p of [0, 1]) {
        const m = res.js.plain.mass[kind][p], U = [res[A].plain.root[kind][p], res[B].plain.root[kind][p]], K = [res[A].raked.root[kind][p], res[B].raked.root[kind][p]];
        const du = maxDiff(U[0], U[1], m), dr = maxDiff(K[0], K[1], m), bound = 2 * du + 1e-6 * P0;
        pr.root[kind + p] = { plain: du, raked: dr, bound, sums: { plain: maxDiff(U[0], U[1]), raked: maxDiff(K[0], K[1]), largest: Math.max(...U[0].map(Math.abs)) } };
        check(`${name} ${A}/${B}: root values of the uniform strategy, player ${p}, ${kind} opponent, per hand: raked difference ${dr.toExponential(3)} <= 2 x ${du.toExponential(3)} + 1e-6 P0`, dr <= bound, pr.root[kind + p]);
      }
      const du = Math.abs(res[A].plain.ex - res[B].plain.ex), dr = Math.abs(res[A].raked.ex - res[B].raked.ex), bound = 2 * du + 1e-4;
      pr.ex = { plain: du, raked: dr, bound };
      check(`${name} ${A}/${B}: exploitability after ${ITER} iterations: raked difference ${dr.toExponential(3)} <= 2 x ${du.toExponential(3)} + 1e-4 points`, dr <= bound, pr.ex);
    }
    spot.jsEx = { plain: res.js.plain.ex, raked: res.js.raked.ex };
  }
  // the closed form on the three cores
  for (const mode of MODES) {
    report.closedForm[mode] = [];
    for (const c of CASES) {
      const g = game(riverSpot(c.rake), mode); let ex = null;
      while (g.iterations < 2000) { g.iterate(100); ex = g.exploitability(); if (ex.pct < 0.01) break; }
      const f = await closedFormFreqs((p) => g.nodeInfo(p, { ev: false, equity: false }), Array.from(g.combos[1]));
      const row = { case: c.name, it: g.iterations, ex: ex.pct, call: f.call, bluff: f.bluff, value: f.value, want: { call: c.call, bluff: c.bluff } };
      report.closedForm[mode].push(row);
      check(`closed form, ${mode}, ${c.name}: call ${f.call.toFixed(4)} (${c.call}), KT bluff ${f.bluff.toFixed(4)} (${c.bluff}), AA bets`, Math.abs(f.call - c.call) <= 0.015 && Math.abs(f.bluff - c.bluff) <= 0.015 && f.value > 0.995 && !!ex.raked === !!c.rake, row);
    }
  }
  // native against the JS core
  if (host) {
    await withHost(host, async (api, solve) => {
      { const info = await api('info'); report.hostInfo = { version: info.version, build: info.build, engine: info.engine }; }   // 5.37: build and the core (engine) too
      for (const name of presets) {
        const spot = report.spots[name], nat = spot.native = {};
        for (const kind of ['plain', 'raked']) {
          const cfg = { ...presetCfg(name, kind === 'raked' ? RAKE : null), gpu: 0, compress: -1 };
          const { st } = await solve(cfg, ITER, 0);
          const file = (await api('save', { name: 'c1d' })).file, x = fs.readFileSync(file), L = x.readUInt32LE(8);
          const it = x.readInt32LE(12 + L + 16), ex = x.readDoubleLE(12 + L + 20); await api('delete', { name: 'c1d' });
          nat[kind] = { it, ex, printed: st.ex, magic: x.subarray(0, 7).toString('latin1'), raked: st.raked === true };
          if (it !== ITER || st.it !== ITER || Math.abs(Math.round(ex * 1e4) / 1e4 - st.ex) > 1e-9 || nat[kind].magic !== (kind === 'raked' ? 'EM8SOL3' : 'EM8SOL2') || nat[kind].raked !== (kind === 'raked'))
            check(`${name} native ${kind}: ${ITER} iterations, the saved exploitability rounds to the printed one, the save kind and the raked flag`, false, nat[kind]);
        }
        const du = Math.abs(nat.plain.ex - spot.jsEx.plain), dr = Math.abs(nat.raked.ex - spot.jsEx.raked), bound = 2 * du + 1e-4;
        nat.diff = { plain: du, raked: dr, bound };
        check(`${name} native/js: exploitability after ${ITER} iterations: raked difference ${dr.toExponential(3)} <= 2 x ${du.toExponential(3)} + 1e-4 points`, dr <= bound, nat.diff);
      }
      report.closedForm.native = [];
      for (const c of CASES) {
        const { meta, st } = await solve(riverSpot(c.rake), 2000, 0.01);
        const f = await closedFormFreqs((p) => api('node', { path: p }), meta.combos[1]);
        const row = { case: c.name, it: st.it, ex: st.ex, call: f.call, bluff: f.bluff, value: f.value, want: { call: c.call, bluff: c.bluff } };
        report.closedForm.native.push(row);
        check(`closed form, native, ${c.name}: call ${f.call.toFixed(4)} (${c.call}), KT bluff ${f.bluff.toFixed(4)} (${c.bluff}), AA bets`, Math.abs(f.call - c.call) <= 0.015 && Math.abs(f.bluff - c.bluff) <= 0.015 && f.value > 0.995 && (st.raked === true) === !!c.rake, row);
      }
    }, huCore);
  }
  const failed = checks.filter(c => !c.passed).length;
  Object.assign(report, { checks, count: checks.length, failed, passed: failed === 0 && checks.length > 0, seconds: (Date.now() - t0) / 1000 });
  const text = JSON.stringify(report, null, 1) + '\n';
  if (outFile) fs.writeFileSync(outFile, text); else process.stdout.write(text);
  console.error(`${checks.length - failed} of ${checks.length} checks passed${host ? '' : ' (no native)'} in ${report.seconds.toFixed(1)} s`);
  process.exit(failed === 0 && checks.length > 0 ? 0 : 1);
}
main().catch(e => { console.error(e.stack || String(e)); process.exit(1); });
