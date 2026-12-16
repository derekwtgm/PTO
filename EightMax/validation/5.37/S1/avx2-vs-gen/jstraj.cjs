// S1 investigation: the JS core's exploitability at fixed iteration counts on the c1d520 Ks7d2c spots (same cfg files)
process.env.EXTRA_LIBS = 'lib_wasm.js,lib_postflop.js';
const fs = require('fs'), EM = require('<em537>/source/tools/loadlib');
const out = {};
for (const k of ['plain', 'raked']) {
  const cfg = JSON.parse(fs.readFileSync('Ks7d2c-' + k + '.json', 'utf8'));
  const ec = EM.postflopEngineCfg({ ...cfg, engine: 'js' }); ec.compress = cfg.compress;
  const g = EM.PostflopGame(ec); out[k] = { engine: g.engine, points: [] };
  for (const n of [1, 10, 20, 50, 100, 200, 500, 1000]) { g.iterate(n - g.iterations); const e = g.exploitability(); out[k].points.push({ it: g.iterations, ex: e.pct }); console.error(k, g.iterations, e.pct); }
}
fs.writeFileSync('js-traj.json', JSON.stringify(out, null, 1));
