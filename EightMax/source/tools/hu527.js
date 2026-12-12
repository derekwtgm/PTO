'use strict';
// EightMax 5.27, item 15 (plan-5.27.json "item15_raked_full_precision"): the 5.21 full-precision check of the heads-up
// postflop cores (tools/hu521.js) on RAKED solves: rake A (5% capped at 1 bb) and rake B (10%, no cap).
//
//   node hu527.js [--host <eightmax>] [--wine-host <EightMax.exe>] [--rakes A,B] [--presets Ks7d2c,...] [--max 1000] [--out <file.json>]
//
// Spots, cores and checkpoints are those of hu521.js. With rake the game is not constant-sum: there is no game value,
// so the intervals of 5.21's A1 mean nothing. Rules (written in plan-5.27.json before this tool was run):
//   A1r every core, every checkpoint, both players: BR_p >= v_p - 1e-9 x P0 (a theorem: a violation proves a defect)
//   A2  every core: |own exploitability - double evaluation| <= 1e-3 points of the pot
//   A3  every core: double exploitability at 1,000 iterations < 0.5 points of the pot
//   A4  every pair of cores at 1,000 iterations: v_0, v_1 and the rake taken E[R] = -(v_0 + v_1) within 0.5 points
//   agree: A1r, A2, A3 and A4 on a preset for a rake.  trust: the core whose largest |own - double| is smallest.
// Exit 0 when the run completed (the verdicts are in the report, failures included); 2 on a usage or run error.
const path = require('path'), fs = require('fs'), os = require('os'), net = require('net'), { spawn } = require('child_process');
process.env.EXTRA_LIBS = 'lib_wasm.js,lib_postflop.js';
const EM = require(path.join(__dirname, 'loadlib'));

const P0 = 6, RAKES = { A: { rate: 0.05, cap: 1 }, B: { rate: 0.10 } }, PRESETS = ['Ks7d2c', 'Qh8s4d', 'Jc9c3h', 'Td6s5s'];
const R = '23456789TJQKA', S = 'cdhs', card = (t) => 4 * R.indexOf(t[0]) + S.indexOf(t[1]);
// the ranges and the tree "fast" of tools/hu520_bits.js, as tools/c1d520.js builds them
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
    sizes: { bet: FAST.bet.map(r => r.slice()), raise: FAST.raise.map(r => r.slice()), donk: FAST.donk.slice() }, iso: 1, rake: { ...rake } };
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
  for (const cp of cps) { g.iterate(cp - g.iterations); const own = g.exploitability(), d = g.check64(); if (!own.raked) throw new Error('core ' + mode + ': the solve is not raked');
    rows.push({ it: g.iterations, own: own.pct, dbl: d.pct, br: d.br, v: d.v }); }
  return { engine: g.engine, rows };
}
async function withHost(cmd, args, threads, fn) {
  const port = await new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hu527-'));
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
    for (let i = 0; ; i++) { try { await api('info'); break; } catch (e) { if (i === (cmd === 'wine' ? 6000 : 1200)) throw new Error('host startup failed: ' + e.message); await sleep(50); } }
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
      if (c.double.zeroSum !== undefined || c.zeroSum !== false) throw new Error('native: the solve is not raked');
      if (c.iterations !== cp) throw new Error(`native: ${c.iterations} iterations, expected ${cp}`);
      rows.push({ it: c.iterations, own: c.float32.pct, dbl: c.double.pct, br: c.double.br, v: c.double.v, printed: st.ex });
    }
    return { engine: 'native-' + build + ' ' + threads + ' thread' + (threads > 1 ? 's' : ''), version: info.version, rows };
  });
}
async function main() {
  const a = process.argv.slice(2), opt = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  const host = opt('--host'), wine = opt('--wine-host'), out = opt('--out'), max = Number(opt('--max') || 1000);
  const presets = opt('--presets') ? opt('--presets').split(',') : PRESETS, rakes = opt('--rakes') ? opt('--rakes').split(',') : Object.keys(RAKES);
  if (presets.some(p => !PRESETS.includes(p)) || rakes.some(r => !RAKES[r]) || !(max >= 1)) { console.error('usage: node hu527.js [--host <eightmax>] [--wine-host <EightMax.exe>] [--rakes A,B] [--presets ...] [--max N] [--out file]'); process.exit(2); }
  const cps = [1, 5, 10, 30, 100, 300, 1000].filter(c => c <= max);
  const plan = JSON.parse(fs.readFileSync(path.join(__dirname, '../../plan-5.27.json'), 'utf8')).item15_raked_full_precision;
  const report = { tool: 'hu527.js', plan: plan.rules, rakes: Object.fromEntries(rakes.map(r => [r, RAKES[r]])), checkpoints: cps, P0, spots: {}, verdicts: {} };
  const pts = (x) => x / P0 * 100, tol = 1e-9 * P0;
  for (const rk of rakes) for (const name of presets) {
    const cfg = presetCfg(name, RAKES[rk]), cores = {}, key = rk + ' ' + name;
    for (const m of ['js', 'simd', 'scalar', 'js64', 'js64p']) { const t0 = Date.now(); cores[m] = runJs(cfg, m, cps); console.error(`${key} ${m}: ${(Date.now() - t0) / 1000} s, ex@${cps.at(-1)} ${cores[m].rows.at(-1).dbl.toFixed(5)}`); }
    if (host) for (const th of [1, 4]) { cores['native' + th] = await runNative(host, [], th, cfg, cps); console.error(`${key} native${th}: ex@${cps.at(-1)} ${cores['native' + th].rows.at(-1).dbl.toFixed(5)}`); }
    if (wine) for (const th of [1, 4]) { cores['win' + th] = await runNative('wine', [wine], th, cfg, cps); console.error(`${key} win${th}: ex@${cps.at(-1)} ${cores['win' + th].rows.at(-1).dbl.toFixed(5)}`); }
    const names = Object.keys(cores), spot = report.spots[key] = { rake: rk, preset: name, cores, pairs: {}, rules: {} };
    for (const n of names) for (const r of cores[n].rows) r.ER = -(r.v[0] + r.v[1]);
    // A1r: BR_p >= v_p - tol
    const a1v = [];
    for (const n of names) for (const r of cores[n].rows) for (let p = 0; p < 2; p++) if (r.br[p] < r.v[p] - tol) a1v.push({ core: n, it: r.it, player: p, br: r.br[p], v: r.v[p] });
    let minSlack = Infinity; for (const n of names) for (const r of cores[n].rows) for (let p = 0; p < 2; p++) minSlack = Math.min(minSlack, r.br[p] - r.v[p]);
    spot.rules.A1r = { holds: a1v.length === 0, violations: a1v, smallestBRminusV: minSlack };
    const a2 = {}; for (const n of names) a2[n] = Math.max(...cores[n].rows.map(r => Math.abs(r.own - r.dbl)));
    spot.rules.A2 = { holds: Object.values(a2).every(x => x <= 1e-3), largestOwnMinusDouble: a2 };
    const a3 = {}; for (const n of names) a3[n] = cores[n].rows.at(-1).dbl;
    spot.rules.A3 = { holds: cps.at(-1) === 1000 && Object.values(a3).every(x => x < 0.5), doubleAtLargest: a3, applies: cps.at(-1) === 1000 };
    // A4 and the drifts between cores
    let a4 = cps.at(-1) === 1000; const a4w = { v0: 0, v1: 0, ER: 0 };
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
      const X = cores[names[i]].rows, Y = cores[names[j]].rows, dif = [];
      cps.forEach((cp, k) => dif.push(Math.abs(X[k].dbl - Y[k].dbl)));
      const x = X.at(-1), y = Y.at(-1), d = { v0: pts(Math.abs(x.v[0] - y.v[0])), v1: pts(Math.abs(x.v[1] - y.v[1])), ER: pts(Math.abs(x.ER - y.ER)) };
      for (const k of Object.keys(d)) { a4w[k] = Math.max(a4w[k], d[k]); if (d[k] > 0.5) a4 = false; }
      spot.pairs[names[i] + '/' + names[j]] = { absDiffDouble: dif, max: Math.max(...dif), at1: dif[0], atLargest: d };
    }
    spot.rules.A4 = { holds: a4, largestPoints: a4w, applies: cps.at(-1) === 1000 };
    spot.agree = spot.rules.A1r.holds && spot.rules.A2.holds && spot.rules.A3.holds && spot.rules.A4.holds;
    spot.atLargest = Object.fromEntries(names.map(n => { const r = cores[n].rows.at(-1); return [n, { v0: pts(r.v[0]), v1: pts(r.v[1]), ER: pts(r.ER), exploitability: r.dbl }]; }));
    console.error(`${key}: A1r ${spot.rules.A1r.holds} A2 ${spot.rules.A2.holds} A3 ${spot.rules.A3.holds} A4 ${a4} (largest v0 ${a4w.v0.toFixed(4)}, v1 ${a4w.v1.toFixed(4)}, E[R] ${a4w.ER.toFixed(4)} points)`);
  }
  const own = {};
  for (const s of Object.values(report.spots)) for (const [n, x] of Object.entries(s.rules.A2.largestOwnMinusDouble)) own[n] = Math.max(own[n] || 0, x);
  const real = Object.keys(own).filter(n => !['js64', 'js64p'].includes(n));   // the test variants are not shipped cores
  report.verdicts = {
    agree: Object.fromEntries(Object.entries(report.spots).map(([k, s]) => [k, s.agree])),
    A1rEverywhere: Object.values(report.spots).every(s => s.rules.A1r.holds),
    largestOwnMinusDouble: own,
    trust: real.sort((x, y) => own[x] - own[y])[0]
  };
  const text = JSON.stringify(report, null, 1);
  if (out) fs.writeFileSync(out, text + '\n'); else process.stdout.write(text + '\n');
  console.error('verdicts: ' + JSON.stringify(report.verdicts));
}
main().catch(e => { console.error(e.stack || e.message); process.exit(2); });
