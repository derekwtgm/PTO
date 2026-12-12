'use strict';
// EightMax 5.21, fix 4 (validation/5.21/plan.json, "fix4 heads-up cores without rake"): the heads-up postflop cores
// against each other WITHOUT rake, scored by one double-precision evaluator.
//
//   node hu521.js [--host <eightmax>] [--wine-host <EightMax.exe>] [--presets Ks7d2c,...] [--max 1000] [--out <file.json>]
//
// Spots: the four presets of C1(d) of 5.20 (tools/c1d520.js: tree fast, the ranges of tools/hu520_bits.js), no rake.
// Cores: js (double arithmetic, float32 storage), simd and scalar (WebAssembly, float32), js64 (test option
// testStorage64: regrets and strategy sums in double), js64p (js64 with player 0's weights one float32 ulp up, test
// option testPerturbW0), and with --host the native solver with one and with four threads (/api/check64 gives the
// double evaluation; the float32 figure is the one /api/status rounds). --wine-host runs the Windows EightMax.exe
// under Wine (its AVX2+FMA build when the processor has AVX2) as two more cores, win1 and win4.
// At every checkpoint each core reports: its own exploitability (pct, its own precision) and the double evaluation of
// its stored average strategy (pct and the interval [-BR1, BR0] that contains the game value).
// Rules (written in plan.json before this tool was run):
//   A1  every pair of cores: their intervals intersect (tolerance 1e-9 x P0)              -> a violation is a defect
//   A2  every core: |own exploitability - double evaluation| <= 1e-3 points of the pot
//   A3  every core: double exploitability at the largest checkpoint < 0.5 points of the pot
//   cause (PRECISION AMPLIFICATION): (i) all cores within 1e-4 points after 1 iteration; (ii) max |js64 - js64p| or
//         max |js64 - js| >= 1/3 of max |js - simd| over the checkpoints; (iii) A1. Native: max |native1 - native4| >= 1/3
//         of max |native1 - js| in place of (ii).
//   trust: the core whose largest |own - double| is smallest.
// Exit 0 when the run completed (the verdicts are in the report, failures included); 2 on a usage or run error.
const path = require('path'), fs = require('fs'), os = require('os'), net = require('net'), { spawn } = require('child_process');
process.env.EXTRA_LIBS = 'lib_wasm.js,lib_postflop.js';
const EM = require(path.join(__dirname, 'loadlib'));

const P0 = 6, PRESETS = ['Ks7d2c', 'Qh8s4d', 'Jc9c3h', 'Td6s5s'];
const R = '23456789TJQKA', S = 'cdhs', card = (t) => 4 * R.indexOf(t[0]) + S.indexOf(t[1]);
// the ranges and the tree "fast" of tools/hu520_bits.js, as tools/c1d520.js builds them
function range(seed, board) {
  let x = seed >>> 0; const rnd = () => { x = (x + 0x6D2B79F5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const w = new Array(1326).fill(0); let k = 0;
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++, k++) if (!board.includes(a) && !board.includes(b) && rnd() < 0.015) w[k] = Math.round((0.2 + 0.8 * rnd()) * 1000) / 1000;
  return w;
}
const FAST = { bet: [['', '33'], ['75', '75'], ['75', '75']], raise: [['a', 'a'], ['a', 'a'], ['a', 'a']], donk: ['', '', ''] };
function presetCfg(name) {
  const board = [0, 2, 4].map(i => card(name.slice(i, i + 2))), seed = 101 + PRESETS.indexOf(name);
  return { board, pot: P0, stack: 40, maxBets: 3, reraise: 'allin', forceAllin: 0.2, ranges: [range(seed * 2, board), range(seed * 2 + 1, board)],
    sizes: { bet: FAST.bet.map(r => r.slice()), raise: FAST.raise.map(r => r.slice()), donk: FAST.donk.slice() }, iso: 1 };
}
const MODS = {};
function game(cfg, mode) {
  const js = mode.startsWith('js');
  const ec = EM.postflopEngineCfg({ ...cfg, engine: js ? 'js' : undefined });
  if (mode === 'js64' || mode === 'js64p') ec.testStorage64 = true;
  if (mode === 'js64p') ec.testPerturbW0 = true;
  if (!js) {
    if (!MODS[mode]) MODS[mode] = new WebAssembly.Module(Buffer.from(mode === 'simd' ? EM.PF_WASM_B64 : EM.PF_WASM_SCALAR_B64, 'base64'));
    EM._pfModule = MODS[mode]; EM._pfKind = mode === 'simd' ? 'wasm-simd' : 'wasm';
  }
  const g = EM.PostflopGame(ec), want = js ? 'js' : { simd: 'wasm-simd', scalar: 'wasm' }[mode];
  if (g.engine.replace('-16bit', '') !== want) throw new Error(`core ${mode}: engine ${g.engine}, expected ${want}`);
  return g;
}
function runJs(cfg, mode, cps) {
  const g = game(cfg, mode), rows = [];
  for (const cp of cps) { g.iterate(cp - g.iterations); const own = g.exploitability(), d = g.check64(); rows.push({ it: g.iterations, own: own.pct, dbl: d.pct, interval: d.interval }); }
  return { engine: g.engine, rows };
}
async function withHost(cmd, args, threads, fn) {
  const port = await new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hu521-'));
  // Wine 9.0 aborts with a very large environment: it is started with a minimal one (as validation/5.6/wine/wrapper-example.sh)
  const wineHome = process.env.EM_WINE_HOME || path.join(os.homedir(), '.em-wine');
  const child = cmd === 'wine'
    ? spawn('env', ['-i', 'HOME=' + wineHome, 'PATH=/usr/bin:/bin', 'WINEPREFIX=' + path.join(wineHome, 'prefix'), 'WINEDEBUG=-all', 'WINEARCH=win64', 'EIGHTMAX_GPU=off', 'EIGHTMAX_THREADS=' + threads, 'wine', ...args, '--no-browser', '--port=' + port], { stdio: 'ignore' })
    : spawn(cmd, [...args, '--no-browser', '--port=' + port], { env: { ...process.env, EIGHTMAX_GPU: 'off', EIGHTMAX_THREADS: String(threads), HOME: home, USERPROFILE: home }, stdio: 'ignore' });
  const api = async (route, body) => {
    const r = await fetch(`http://127.0.0.1:${port}/api/${route}`, body === undefined ? {} : { method: 'POST', headers: { 'X-EightMax': '1' }, body: JSON.stringify(body) });
    const t = await r.text(); if (r.status !== 200) throw new Error(route + ' ' + r.status + ' ' + t); return JSON.parse(t);
  };
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  try {
    for (let i = 0; ; i++) { try { await api('info'); break; } catch (e) { if (i === 1200) throw new Error('host startup failed: ' + e.message); await sleep(50); } }
    return await fn(api, sleep);
  } finally {
    child.kill('SIGTERM'); await sleep(200); fs.rmSync(home, { recursive: true, force: true });
    if (cmd === 'wine') require('child_process').spawnSync('env', ['-i', 'HOME=' + wineHome, 'PATH=/usr/bin:/bin', 'WINEPREFIX=' + path.join(wineHome, 'prefix'), 'wineserver', '-k'], { stdio: 'ignore' });
  }
}
async function runNative(cmd, args, threads, cfg, cps) {
  return withHost(cmd, args, threads, async (api, sleep) => {
    const info = await api('info'); await api('build', { ...cfg, gpu: 0, compress: 0 }); const rows = []; let build = null;
    for (const cp of cps) {
      await api('solve', { maxIter: cp, target: 0, power: 0 });
      let st; do { await sleep(20); st = await api('status'); } while (!(st.done && !st.running));
      if (st.error) throw new Error('native solve: ' + st.error);
      const c = await api('check64', {}); build = c.build;
      if (c.iterations !== cp) throw new Error(`native: ${c.iterations} iterations, expected ${cp}`);
      rows.push({ it: c.iterations, own: c.float32.pct, dbl: c.double.pct, interval: c.double.interval, printed: st.ex });
    }
    return { engine: 'native-' + build + ' ' + threads + ' thread' + (threads > 1 ? 's' : ''), version: info.version, rows };
  });
}
async function main() {
  const a = process.argv.slice(2), opt = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  const host = opt('--host'), wine = opt('--wine-host'), out = opt('--out'), max = Number(opt('--max') || 1000);
  const presets = opt('--presets') ? opt('--presets').split(',') : PRESETS;
  if (presets.some(p => !PRESETS.includes(p)) || !(max >= 1)) { console.error('usage: node hu521.js [--host <eightmax>] [--wine-host <EightMax.exe>] [--presets ...] [--max N] [--out file]'); process.exit(2); }
  const cps = [1, 5, 10, 30, 100, 300, 1000].filter(c => c <= max);
  const plan = JSON.parse(fs.readFileSync(path.join(__dirname, '../../validation/5.21/plan.json'), 'utf8'))['fix4 heads-up cores without rake'];
  const report = { tool: 'hu521.js', plan: plan.agreement, checkpoints: cps, P0, spots: {}, verdicts: {} };
  for (const name of presets) {
    const cfg = presetCfg(name), cores = {};
    for (const m of ['js', 'simd', 'scalar', 'js64', 'js64p']) { const t0 = Date.now(); cores[m] = runJs(cfg, m, cps); console.error(`${name} ${m}: ${(Date.now() - t0) / 1000} s, ex@${cps.at(-1)} ${cores[m].rows.at(-1).dbl.toFixed(5)}`); }
    if (host) for (const th of [1, 4]) { cores['native' + th] = await runNative(host, [], th, cfg, cps); console.error(`${name} native${th}: ex@${cps.at(-1)} ${cores['native' + th].rows.at(-1).dbl.toFixed(5)}`); }
    if (wine) for (const th of [1, 4]) { cores['win' + th] = await runNative('wine', [wine], th, cfg, cps); console.error(`${name} win${th}: ex@${cps.at(-1)} ${cores['win' + th].rows.at(-1).dbl.toFixed(5)}`); }
    const names = Object.keys(cores), spot = report.spots[name] = { cores, pairs: {}, rules: {} };
    // A1: intervals intersect
    let a1 = true; const tol = 1e-9 * P0, a1v = [];
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
      const X = cores[names[i]].rows, Y = cores[names[j]].rows, dif = [];
      cps.forEach((cp, k) => {
        const [xl, xh] = X[k].interval, [yl, yh] = Y[k].interval, gap = Math.max(xl, yl) - Math.min(xh, yh);
        if (gap > tol) { a1 = false; a1v.push({ pair: names[i] + '/' + names[j], it: cp, gap }); }
        dif.push(Math.abs(X[k].dbl - Y[k].dbl));
      });
      spot.pairs[names[i] + '/' + names[j]] = { absDiffDouble: dif, max: Math.max(...dif), at1: dif[0] };
    }
    spot.rules.A1 = { holds: a1, violations: a1v };
    const a2 = {}; for (const n of names) a2[n] = Math.max(...cores[n].rows.map(r => Math.abs(r.own - r.dbl)));
    spot.rules.A2 = { holds: Object.values(a2).every(x => x <= 1e-3), largestOwnMinusDouble: a2 };
    const a3 = {}; for (const n of names) a3[n] = cores[n].rows.at(-1).dbl;
    spot.rules.A3 = { holds: cps.at(-1) === 1000 && Object.values(a3).every(x => x < 0.5), doubleAtLargest: a3, applies: cps.at(-1) === 1000 };
    spot.agree = spot.rules.A1.holds && spot.rules.A2.holds && spot.rules.A3.holds;
    // cause
    const pmax = (x, y) => (spot.pairs[x + '/' + y] || spot.pairs[y + '/' + x]).max, pat1 = (x, y) => (spot.pairs[x + '/' + y] || spot.pairs[y + '/' + x]).at1;
    const at1 = Math.max(...Object.values(spot.pairs).map(p => p.at1));
    const rounding = Math.max(pmax('js64', 'js64p'), pmax('js64', 'js')), jsSimd = pmax('js', 'simd');
    const cause = { at1, i: at1 <= 1e-4, roundingDrift: rounding, jsSimdDrift: jsSimd, ii: rounding >= jsSimd / 3, iii: a1 };
    if (cores.native1) { cause.native = { threadsDrift: pmax('native1', 'native4'), nativeJsDrift: pmax('native1', 'js') }; cause.native.ii = cause.native.threadsDrift >= cause.native.nativeJsDrift / 3; }
    if (cores.win1) cause.windows = { ...(cores.native1 ? { win1Native1: pmax('win1', 'native1') } : {}), win1Js: pmax('win1', 'js'), win1Win4: pmax('win1', 'win4') };
    cause.precisionAmplification = cause.i && cause.ii && cause.iii && (!cause.native || cause.native.ii);
    spot.cause = cause;
    console.error(`${name}: A1 ${a1} A2 ${spot.rules.A2.holds} A3 ${spot.rules.A3.holds}; drift js/simd ${jsSimd.toExponential(2)}, rounding alone ${rounding.toExponential(2)}; precision amplification ${cause.precisionAmplification}`);
  }
  // trust: the smallest largest |own - double| over the spots
  const own = {};
  for (const s of Object.values(report.spots)) for (const [n, x] of Object.entries(s.rules.A2.largestOwnMinusDouble)) own[n] = Math.max(own[n] || 0, x);
  const real = Object.keys(own).filter(n => !['js64', 'js64p'].includes(n));   // the test variants are not shipped cores
  report.verdicts = {
    agree: Object.fromEntries(Object.entries(report.spots).map(([k, s]) => [k, s.agree])),
    A1everywhere: Object.values(report.spots).every(s => s.rules.A1.holds),
    precisionAmplification: Object.fromEntries(Object.entries(report.spots).map(([k, s]) => [k, s.cause.precisionAmplification])),
    largestOwnMinusDouble: own,
    trust: real.sort((x, y) => own[x] - own[y])[0]
  };
  const text = JSON.stringify(report, null, 1);
  if (out) fs.writeFileSync(out, text + '\n'); else process.stdout.write(text + '\n');
  console.error('verdicts: ' + JSON.stringify(report.verdicts));
}
main().catch(e => { console.error(e.stack || e.message); process.exit(2); });
