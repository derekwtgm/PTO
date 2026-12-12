'use strict';
// EightMax 5.20, plan rule B0(d): bit fingerprints of the heads-up postflop solver without rake.
// Recorded with the 5.19 sources before any 5.20 edit, and checked against the 5.20 sources.
//
//   node hu520_bits.js <source dir> js|simd|scalar <out.json>     the JS core or a WebAssembly core (one per process)
//   node hu520_bits.js <source dir> native <host executable> <out.json>   the native solver through the host's API
//   node hu520_bits.js compare <a.json> <b.json>                   exit 0 if every fingerprint is equal
//
// A fingerprint is: the exploitability (bits of the double), the average strategy of every decision node up to three
// actions from the root (SHA-256 of the Float64 bits), and for the JS and WebAssembly cores the root values of both
// players against a uniform opponent (SHA-256). The native host prints rounded numbers, so for it the full-precision
// fingerprint is the SHA-256 of the solution it saves (EM8SOL2: exploitability as a double, per-node f32 scales,
// 16-bit strategy). 60 iterations, fixed spots (below), no rake.
const path = require('path'), fs = require('fs'), crypto = require('crypto');
const ITER = 60;
const sha = (arr) => { const f = Float64Array.from(arr); return crypto.createHash('sha256').update(Buffer.from(f.buffer)).digest('hex'); };
const bits = (x) => { const b = Buffer.alloc(8); b.writeDoubleBE(x); return b.toString('hex'); };
const R = '23456789TJQKA', S = 'cdhs', card = (t) => 4 * R.indexOf(t[0]) + S.indexOf(t[1]);
const boardOf = (s) => [0, 2, 4].map(i => card(s.slice(i, i + 2)));
// deterministic ranges: about 18 combinations each, weights in (0.2, 1], none touching the board
function range(seed, board) {
  let x = seed >>> 0; const rnd = () => { x = (x + 0x6D2B79F5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const w = new Array(1326).fill(0); let k = 0;
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++, k++) if (!board.includes(a) && !board.includes(b) && rnd() < 0.015) w[k] = Math.round((0.2 + 0.8 * rnd()) * 1000) / 1000;
  return w;
}
// the app's trees "fast" and "srp" (web/app.js TREES), preflop raiser in position
const TREES = {
  fast: [{ r: '33', c: '', rR: 'a', cR: 'a' }, { r: '75', c: '75', rR: 'a', cR: 'a', donk: '' }, { r: '75', c: '75', rR: 'a', cR: 'a', donk: '' }],
  srp: [{ r: '33,75,125', c: '', rR: 'a', cR: '3x,a' }, { r: '50,100', c: '66', rR: 'a', cR: 'a', donk: '' }, { r: '33,75,150', c: '66', rR: 'a', cR: 'a', donk: '' }]
};
const sizesOf = (t) => ({ bet: TREES[t].map(x => [x.c, x.r]), raise: TREES[t].map(x => [x.cR, x.rR]), donk: TREES[t].map((x, s) => (s ? (x.donk != null ? x.donk : x.c) : '')) });
function icmTables(stack, pot) {
  // a fixed concave prize curve in chips: u(x) = sqrt(x) scaled, for both players
  const n = Math.round(2 * stack + pot) + 1, u0 = [], u1 = [];
  for (let i = 0; i < n; i++) { u0.push(Math.sqrt(i) / Math.sqrt(n - 1)); u1.push(Math.sqrt(i) / Math.sqrt(n - 1)); }
  return { x0: 0, dx: 1, b0: stack, u0, u1 };
}
function spots() {
  const out = [];
  ['Ks7d2c', 'Qh8s4d', 'Jc9c3h', 'Td6s5s'].forEach((b, i) => ['fast', 'srp'].forEach(t => out.push({ name: b + '-' + t, board: b, tree: t, seed: 101 + i })));
  out.push({ name: 'Ks7d2c-fast-iso0', board: 'Ks7d2c', tree: 'fast', seed: 101, iso: 0 });
  out.push({ name: 'Ks7d2c-fast-16bit', board: 'Ks7d2c', tree: 'fast', seed: 101, compress: 1 });
  out.push({ name: 'Ks7d2c-fast-32bit', board: 'Ks7d2c', tree: 'fast', seed: 101, compress: 0 });
  out.push({ name: 'Qh8s4d-fast-icm', board: 'Qh8s4d', tree: 'fast', seed: 102, icm: true });
  return out.map(s => {
    const board = boardOf(s.board), pot = 6, stack = 40;
    const cfg = { board, pot, stack, maxBets: 3, reraise: 'allin', forceAllin: 0.2, ranges: [range(s.seed * 2, board), range(s.seed * 2 + 1, board)], sizes: sizesOf(s.tree), iso: s.iso != null ? s.iso : 1 };
    if (s.compress != null) cfg.compress = s.compress;
    if (s.icm) cfg.icm = icmTables(stack, pot);
    return { name: s.name, cfg };
  });
}
// every decision path up to three actions deep
function paths(info, maxDepth) {
  const out = [];
  (function go(p) { const i = info(p); if (!i || i.type !== 'player') return; out.push({ p, s: i.strategy }); if (p.length >= maxDepth) return; i.actions.forEach((a, k) => { if (a.childType === 'player' || a.childType === 'chance') go(p.concat([k])); }); })([]);
  return out;
}
async function main() {
  const [srcOrCmd, mode, x, y] = process.argv.slice(2);
  if (srcOrCmd === 'compare') {
    const A = JSON.parse(fs.readFileSync(mode, 'utf8')), B = JSON.parse(fs.readFileSync(x, 'utf8')); let bad = 0;
    for (const k of Object.keys(A.spots)) { const a = JSON.stringify(A.spots[k]), b = JSON.stringify(B.spots[k]); if (a !== b) { bad++; console.log('DIFFERENT ' + k); } else console.log('identical ' + k); }
    if (Object.keys(A.spots).length !== Object.keys(B.spots).length) { bad++; console.log('DIFFERENT spot lists'); }
    console.log(bad ? bad + ' different' : 'all ' + Object.keys(A.spots).length + ' identical'); process.exit(bad ? 1 : 0);
  }
  const src = path.resolve(srcOrCmd), res = { mode, iterations: ITER, spots: {} };
  if (mode === 'native') {
    const { spawn } = require('child_process'), http = require('http'), net = require('net'), os = require('os');
    const port = await new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hu520-'));
    const viaWine = x.toLowerCase().endsWith('.exe') && process.platform !== 'win32';
    const env = { ...process.env, EIGHTMAX_GPU: 'off', EIGHTMAX_THREADS: '1', HOME: home, USERPROFILE: home, WINEDEBUG: '-all' };
    const child = viaWine ? spawn('wine', [x, '--no-browser', '--port=' + port], { env }) : spawn(x, ['--no-browser', '--port=' + port], { env });
    const req = (route, body) => new Promise((resolve, reject) => {
      const data = body === undefined ? null : Buffer.from(JSON.stringify(body));
      const r = http.request({ host: '127.0.0.1', port, method: data ? 'POST' : 'GET', path: '/api/' + route, timeout: 600000, headers: { Host: '127.0.0.1:' + port, ...(data ? { 'X-EightMax': '1', 'Content-Type': 'application/json', 'Content-Length': data.length } : { 'Content-Length': 0 }) } }, (rs) => {
        const parts = []; rs.on('data', c => parts.push(c)); rs.on('end', () => { const t = Buffer.concat(parts).toString(); if (rs.statusCode !== 200) reject(Error(route + ' ' + rs.statusCode + ' ' + t)); else resolve(JSON.parse(t)); });
      }); r.on('error', reject); if (data) r.write(data); r.end();
    });
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    try {
      for (let i = 0; i < 200; i++) { try { await req('info'); break; } catch (e) { await sleep(200); } }
      res.host = await req('info');
      for (const s of spots()) {
        const c = { ...s.cfg, gpu: 0 }; if (c.compress == null) c.compress = -1;
        await req('build', c); await req('solve', { maxIter: ITER, target: 0, power: 0 });
        let st; do { await sleep(50); st = await req('status'); } while (!(st.done && !st.running));
        const nodes = []; const cache = new Map();
        const info = (p) => cache.get(p.join(','));
        // breadth-first fetch of the nodes up to three actions deep
        let level = [[]];
        for (let d = 0; d <= 3 && level.length; d++) {
          const next = [];
          for (const p of level) { const i = await req('node', { path: p }); cache.set(p.join(','), i); if (i.type !== 'player') continue; if (d < 3) (i.actions || []).forEach((a, k) => next.push(p.concat([k]))); }
          level = next;
        }
        for (const [k, i] of cache) if (i.type === 'player') nodes.push({ p: k, s: sha(i.strategy) });
        // the host prints ex and strategies rounded; the saved solution holds ex as a full double, every node's scale
        // as f32 and the strategy in 16 bits: its SHA-256 is the full-precision fingerprint
        const nm = 'b0d-' + s.name.replace(/[^A-Za-z0-9-]/g, ''), sv = await req('save', { name: nm });
        const saved = crypto.createHash('sha256').update(fs.readFileSync(sv.file)).digest('hex'); await req('delete', { name: nm });
        res.spots[s.name] = { it: st.it, ex: bits(st.ex), nodes, saved };
        console.log(s.name, st.it, st.ex);
      }
    } finally { child.kill('SIGTERM'); }
  } else {
    process.env.EXTRA_LIBS = 'lib_wasm.js,lib_postflop.js';
    const EM = require(path.join(src, 'tools/loadlib.js'));
    if (mode === 'scalar') { const bin = Buffer.from(EM.PF_WASM_SCALAR_B64, 'base64'); EM._pfModule = new WebAssembly.Module(bin); EM._pfKind = 'wasm'; }
    for (const s of spots()) {
      const cfg = EM.postflopEngineCfg({ ...s.cfg, engine: mode === 'js' ? 'js' : undefined });
      if (s.cfg.compress != null) cfg.compress = s.cfg.compress;
      const g = EM.PostflopGame(cfg);
      while (g.iterations < ITER) g.iterate(10);
      const ex = g.exploitability();
      const nodes = paths((p) => g.nodeInfo(p), 3).map(n => ({ p: n.p.join(','), s: sha(n.s) }));
      const ro = [new Float64Array(g.combos[1].length).fill(1), new Float64Array(g.combos[0].length).fill(1)];
      const root = [0, 1].map(p => sha(g.evalRoot(p, ro[p], new Float64Array(g.combos[p].length))));
      res.spots[s.name] = { engine: g.engine, it: g.iterations, ex: bits(ex.pct), chips: bits(ex.chips), nodes, root };
      console.log(s.name, g.engine, ex.pct);
    }
  }
  fs.writeFileSync(y || x, JSON.stringify(res, null, 1));
}
main().catch(e => { console.error(e.stack || String(e)); process.exit(1); });
