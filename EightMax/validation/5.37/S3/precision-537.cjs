'use strict';
// EightMax 5.37 package S3 (m66-design 4 item 3): independent numerical validation of the reduced-precision option sums8=1
// (8-bit strategy sums with a per-node scale, 16-bit regrets). For every tree the same solve (same iterations, checks every
// K iterations, same core, threads, det=1) is run three ways: float32 storage (cfg compress 0), 16-bit storage (compress 1,
// the storage of every large tree) and sums8=1; at each check the exploitability of the average strategy (the solver's
// float32 evaluation) is recorded, and the saved solution is scored again by --hu-check64 (double precision).
// Acceptance rule (MATHEMATICAL-VALIDATION-5.37.md section 9), fixed after the development pilots (dev/precision-pilot-*.json,
// whose results it had seen; the S3 review notes it; the outcome is FAIL, so no approval followed): sums8 passes only if on EVERY tree the
// final exploitability (float32 evaluation and check64) is at most that of 16-bit storage plus 0.05 points of the pot
// (one tenth of the Workbench target 0.5 %), AND at most that of float32 storage plus 0.05 points. Otherwise it is shipped
// off and documented as failed.
// usage: node precision-537.cjs --mwcli MWCLI --out OUT.json --work DIR [--iters 300] [--every 50] [--threads 2] [--trees a,b]
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), crypto = require('node:crypto');
const { CFGS, BIG } = require('./hu-cfgs-537.cjs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const M = path.resolve(arg('mwcli')), OUT = path.resolve(arg('out')), WORK = path.resolve(arg('work')), IT = arg('iters', '300'), EV = arg('every', '50'), TH = arg('threads', '2');
const TOL = 0.05;
const ALL = { ...CFGS, ...BIG };
const trees = arg('trees', 'river-f32,turn-f32,turn-16,turn-rake,turn-icm,flop-allin,flop-f32,flop-16,flop-iso,flop-iso16,m-a').split(',');
fs.mkdirSync(WORK, { recursive: true });
const sh = (b) => crypto.createHash('sha256').update(b).digest('hex');
function run(args) {
  const r = cp.spawnSync(M, args, { cwd: WORK, env: { ...process.env, EIGHTMAX_HU_SUMS8_EXPERIMENTAL: '1' }, encoding: 'utf8', maxBuffer: 1 << 26, timeout: 3600000 });
  if (r.status !== 0) throw new Error(args.join(' ') + ': exit ' + r.status + ' ' + r.stderr);
  return JSON.parse(r.stdout);
}
const rows = []; let pass = true;
for (const t of trees) {
  const row = { tree: t, variants: {} };
  for (const [v, compress, extra] of [['float32', 0, []], ['16-bit', 1, []], ['sums8', 1, ['sums8=1']]]) {
    const cfg = JSON.stringify({ ...ALL[t], compress }), f = path.join(WORK, t + '-' + v + '.cfg.json'); fs.writeFileSync(f, cfg);
    const s = run(['--hu-solve', f, 'p.husol', 'maxIter=' + IT, 'checkEvery=' + EV, 'target=0', 'threads=' + TH, 'core=gen', ...extra]);
    const c = run(['--hu-check64', 'p.husol']);
    row.variants[v] = { cfgSha256: sh(cfg), iterations: s.iterations, stats: { nodes: s.stats.nodes, floats: s.stats.floats, compressed: s.stats.compressed, memMB: s.stats.memMB },
      storage: s.storage || null, label: s.precisionLabel || null, checks: s.checks.map(k => ({ it: k.it, ex: k.ex })), final: s.exploitabilityPct,
      check64: c.double ? c.double.pct : null, secondsPerIteration: s.secondsPerIteration, solutionSha256: s.solution.sha256 };
    fs.rmSync(path.join(WORK, 'p.husol'), { force: true });
  }
  const V = row.variants;
  row.diff = { sums8Minus16bit: V.sums8.final - V['16-bit'].final, sums8Minus16bitCheck64: V.sums8.check64 - V['16-bit'].check64,
    sums8MinusFloat32: V.sums8.final - V.float32.final, sums8MinusFloat32Check64: V.sums8.check64 - V.float32.check64,
    bit16MinusFloat32: V['16-bit'].final - V.float32.final };
  row.pass = row.diff.sums8Minus16bit <= TOL && row.diff.sums8Minus16bitCheck64 <= TOL && row.diff.sums8MinusFloat32 <= TOL && row.diff.sums8MinusFloat32Check64 <= TOL;
  pass = pass && row.pass; rows.push(row); console.log(JSON.stringify({ tree: t, final: [V.float32.final, V['16-bit'].final, V.sums8.final], check64: [V.float32.check64, V['16-bit'].check64, V.sums8.check64], pass: row.pass }));
}
const build = cp.spawnSync(M, ['--build-id'], { encoding: 'utf8' }).stdout.trim();
const res = { format: 'eightmax-537-hu-precision', tool: 'validation/5.37/S3/precision-537.cjs', build,
  rule: 'sums8 passes only if on every tree final exploitability (float32 evaluation and check64) <= 16-bit + ' + TOL + ' and <= float32 + ' + TOL + ' points of the pot',
  iterations: +IT, checkEvery: +EV, threads: +TH, core: 'gen', rows, trees: rows.length, treesPassing: rows.filter(r => r.pass).length, pass };
fs.writeFileSync(OUT, JSON.stringify(res, null, 1) + '\n');
console.log(JSON.stringify({ trees: res.trees, treesPassing: res.treesPassing, pass }));
