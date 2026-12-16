'use strict';
// EightMax 5.37 package S3 (m66-design 4 item 1): heads-up bit identity of the new program with the 5.36 release program.
// For every tree (river, turn and flop trees of hu-cfgs-537.cjs: float32 and 16-bit, rake, ICM tables, all-in runouts and
// suit isomorphism), every core (gen; avx2 when the processor has AVX2+FMA) and 1 and 2 threads, the 5.36 program solves
// once and the new program three times: without a 5.37 option, with layout=full and with layout=compact. Compared, byte
// for byte: the solution file (sha256), exploitabilityPct/Chips and every check (it, ex, chips), the --hu-node output at
// precision=full for several paths (the root, decisions below it and the nodes after a bet and a call, which go through
// the next street's chance node), and the --hu-check64 output (without its timing and memory fields).
// usage: node hu-identity-537.cjs --new MWCLI --old MWCLI536 --out OUT.json --work DIR [--trees a,b] [--iters 20]
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), crypto = require('node:crypto');
const { CFGS } = require('./hu-cfgs-537.cjs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const NEW = path.resolve(arg('new')), OLD = path.resolve(arg('old')), OUT = path.resolve(arg('out')), WORK = path.resolve(arg('work')), IT = arg('iters', '20');
const trees = arg('trees', Object.keys(CFGS).join(',')).split(',');
fs.mkdirSync(WORK, { recursive: true });
const sh = (b) => crypto.createHash('sha256').update(b).digest('hex');
const bid = (p) => cp.spawnSync(p, ['--build-id'], { encoding: 'utf8' }).stdout.trim().replace(/^EightMaxBuild=/, '');
function run(prog, args) {
  const r = cp.spawnSync(prog, args, { cwd: WORK, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 3600000 });
  if (r.status !== 0) throw new Error(path.basename(prog) + ' ' + args.join(' ') + ': exit ' + r.status + ' ' + r.stderr);
  return r.stdout;
}
const PATHS = [[], [0], [1], [0, 0], [0, 1], [1, 1], [1, 1, 0], [0, 1, 1]];   // a path that does not exist is recorded as refused, on both sides
for (let i = 0; i < PATHS.length; i++) fs.writeFileSync(path.join(WORK, 'p' + i + '.json'), JSON.stringify({ path: PATHS[i] }));
function nodeOut(prog, sol) {
  return PATHS.map((_, i) => { const r = cp.spawnSync(prog, ['--hu-node', sol, 'p' + i + '.json', 'precision=full'], { cwd: WORK, encoding: 'utf8', maxBuffer: 1 << 28 });
    return r.status === 0 ? sh(r.stdout) : 'exit ' + r.status; });
}
const dropTiming = (j) => { const o = {}; for (const k of Object.keys(j)) if (!/Seconds|seconds|Rss|memMiB|build/.test(k)) o[k] = j[k]; return o; };
function solveSummary(prog, cfg, sol, opts) {
  const j = JSON.parse(run(prog, ['--hu-solve', cfg, sol, ...opts]));
  return { solution: sh(fs.readFileSync(path.join(WORK, sol))), iterations: j.iterations, ex: j.exploitabilityPct, chips: j.exploitabilityChips,
    checks: j.checks.map((c) => [c.it, c.ex, c.chips]), nodes: nodeOut(prog, sol),
    check64: sh(JSON.stringify(dropTiming(JSON.parse(run(prog, ['--hu-check64', sol, 'core=gen', 'threads=1'])))))};
}
const caps = JSON.parse(run(NEW, ['--capabilities']));
// avx2 only where the processor has AVX2 and FMA (the program refuses core=avx2 otherwise: exit 1, "lacks AVX2 or FMA")
const avx2Probe = cp.spawnSync(NEW, ['--hu-estimate', 'p0.json', 'core=avx2'], { cwd: WORK, encoding: 'utf8' });
const coreList = caps.huSolver.cores.includes('avx2') && !/lacks AVX2/.test(avx2Probe.stderr) ? ['gen', 'avx2'] : ['gen'];
const rows = []; let all = true;
for (const t of trees) {
  const f = t + '.cfg.json'; fs.writeFileSync(path.join(WORK, f), JSON.stringify(CFGS[t]));
  for (const core of coreList) for (const th of ['1', '2']) {
    const opts = ['target=0', 'maxIter=' + IT, 'checkEvery=5', 'core=' + core, 'threads=' + th];
    const old = solveSummary(OLD, f, 'old.husol', opts);
    const row = { tree: t, core, threads: +th, old536: { solution: old.solution, ex: old.ex, checks: old.checks.length } , same: {} };
    for (const [name, extra] of [['default', []], ['layoutFull', ['layout=full']], ['layoutCompact', ['layout=compact']]]) {
      const n = solveSummary(NEW, f, 'new.husol', [...opts, ...extra]);
      const d = {};
      for (const k of ['solution', 'iterations', 'ex', 'chips', 'checks', 'nodes', 'check64']) d[k] = JSON.stringify(n[k]) === JSON.stringify(old[k]);
      d.all = Object.values(d).every(Boolean); all = all && d.all; row.same[name] = d;
    }
    row.nodePaths = old.nodes.filter((x) => !x.startsWith('exit')).length;
    rows.push(row); console.log(JSON.stringify(row));
  }
}
for (const x of ['old.husol', 'new.husol']) fs.rmSync(path.join(WORK, x), { force: true });
const res = { format: 'eightmax-537-hu-identity', tool: 'validation/5.37/S3/hu-identity-537.cjs', builds: { new: bid(NEW), old536: bid(OLD) },
  solve: 'target=0 maxIter=' + IT + ' checkEvery=5', cores: coreList, paths: PATHS, rows,
  summary: { cases: rows.length, comparisons: rows.length * 3, allIdentical: all } };
fs.writeFileSync(OUT, JSON.stringify(res, null, 1) + '\n');
console.log(JSON.stringify(res.summary));
process.exitCode = all ? 0 : 1;
