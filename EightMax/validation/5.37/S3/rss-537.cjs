'use strict';
// EightMax 5.37 package S3 (m66-design 4 items 1 and 2): heads-up memory, predicted vs measured.
// For every tree: --hu-estimate (new program, layout=full and layout=compact: stats.memMB, predictedPeakRssMiB) and a real
// --hu-solve (maxIter=30 checkEvery=10: three checks and the save; after 2 iterations zero-reach pruning has not yet touched every page, see RELEASE-5.37.md) whose processPeakRssMiB (getrusage
// ru_maxrss) is the measured peak; and the 5.36 program's --hu-solve of the same tree (its memMB estimate and its peak).
// usage: node rss-537.cjs --new MWCLI --old MWCLI536 --out OUT.json --work DIR [--trees a,b,...] [--threads 2]
//        node rss-537.cjs --merge A.json,B.json --out OUT.json   (the parts of a run split to stay under 20 minutes)
//          [--cfgdir DIR: also every DIR/*.json as a tree, e.g. the cfgs of the 16 refused cells, ci-cells-537.json]
//          [--estimate-only: --hu-estimate of both layouts, no solve (trees above the runner's memory)]
// Trees above 4096 MiB (m-f, m-g, the 16 cells) are not run on the development machine (4096 MiB a process): CI, README.txt.
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), crypto = require('node:crypto');
const { CFGS, BIG } = require('./hu-cfgs-537.cjs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const NEW = path.resolve(arg('new', '.')), OLD = path.resolve(arg('old', '.')), OUT = path.resolve(arg('out')), WORK = path.resolve(arg('work', '.')), TH = arg('threads', '2');
const ALL = { ...CFGS, ...BIG }, EST = process.argv.includes('--estimate-only'), CFGDIR = arg('cfgdir');
const extra = CFGDIR ? fs.readdirSync(CFGDIR).filter((f) => f.endsWith('.json')).sort() : [];
for (const f of extra) ALL['cfgdir:' + f.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(CFGDIR, f), 'utf8'));
const trees = [...arg('trees', 'river-f32,turn-16,flop-allin,flop-f32,m-a,m-b,m-d,m-c,m-e').split(',').filter(Boolean), ...extra.map((f) => 'cfgdir:' + f.slice(0, -5))];
// S3 review (MINOR-4): the 5 % target of m66-design 4 item 2 with a verdict per size band, the bands fixed by the 5.36
// estimate stats.memMB of the tree (small < 10 MiB, medium 10 to 100 MiB, large >= 100 MiB): PASS when every run of the
// band (both layouts) is within 5 % of its measured peak. "designTarget": the trees whose two runs are both within 5 %
// (the design asks for 6 trees of different sizes).
const BANDS = [['small (< 10 MiB)', 0, 10], ['medium (10 to 100 MiB)', 10, 100], ['large (>= 100 MiB)', 100, Infinity]];
function summarize(rows) {
  const runs = rows.flatMap((r) => [r.full, r.compact]);
  const bands = BANDS.map(([name, lo, hi]) => { const rs = rows.filter((r) => r.old.memMB >= lo && r.old.memMB < hi);
    const e = rs.flatMap((r) => [r.full.relativeError, r.compact.relativeError]);
    return { band: name, trees: rs.map((r) => r.tree), runs: e.length, within5pct: rs.reduce((n, r) => n + (r.full.within5pct ? 1 : 0) + (r.compact.within5pct ? 1 : 0), 0),
      maxAbsRelativeError: e.length ? Math.max(...e.map(Math.abs)) : null, verdict: !e.length ? 'NOT MEASURED' : rs.every((r) => r.full.within5pct && r.compact.within5pct) ? 'PASS' : 'FAIL' }; });
  const ok = rows.filter((r) => r.full.within5pct && r.compact.within5pct);
  return { trees: rows.length, threads: [...new Set(rows.map((r) => r.threads || +TH))], within5pct: runs.filter((x) => x.within5pct).length, of: runs.length,
    maxAbsRelativeError: Math.max(...runs.map((x) => Math.abs(x.relativeError))), bands,
    designTarget: { rule: '6 trees of different sizes, both layouts within 5 %', trees: ok.map((r) => r.tree + ' ' + r.old.memMB + ' MiB'), met: new Set(ok.map((r) => r.old.memMB)).size >= 6 },
    allSameSolutionAs536: rows.every((r) => r.full.sameSolutionAs536 && r.compact.sameSolutionAs536) };
}
const MERGE = arg('merge');
if (MERGE) {   // node rss-537.cjs --merge a.json,b.json --out OUT.json: one file and one summary from runs split to stay short
  const parts = MERGE.split(',').map((f) => JSON.parse(fs.readFileSync(path.resolve(f), 'utf8')));
  const rows = parts.flatMap((p) => p.rows.map((r) => ({ ...r, threads: p.threads })));
  const res = { format: 'eightmax-537-hu-rss', tool: 'validation/5.37/S3/rss-537.cjs', parts: MERGE.split(',').map((f) => path.basename(f)), threads: [...new Set(parts.map((p) => p.threads))],
    solve: parts[0].solve, builds: parts[0].builds, rows, summary: summarize(rows) };
  if (parts.some((p) => JSON.stringify(p.builds) !== JSON.stringify(res.builds))) throw new Error('the parts come from different builds');
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1) + '\n'); console.log(JSON.stringify(res.summary)); process.exit(0);
}
{
fs.mkdirSync(WORK, { recursive: true });
const sh = (b) => crypto.createHash('sha256').update(b).digest('hex');
function run(prog, args) {
  const t0 = Date.now(), r = cp.spawnSync(prog, args, { cwd: WORK, encoding: 'utf8', maxBuffer: 1 << 26, timeout: 3600000 });
  if (r.status !== 0) throw new Error(prog + ' ' + args.join(' ') + ': exit ' + r.status + ' ' + r.stderr);
  return { j: JSON.parse(r.stdout), wall: (Date.now() - t0) / 1000 };
}
const bid = (p) => cp.spawnSync(p, ['--build-id'], { encoding: 'utf8' }).stdout.trim().replace(/^EightMaxBuild=/, '');
const rows = [];
for (const t of trees) {
  const cfg = JSON.stringify(ALL[t]); const f = path.join(WORK, t.replace(/[^\w.-]/g, '_') + '.cfg.json'); fs.writeFileSync(f, cfg);
  const row = { tree: t, cfgSha256: sh(cfg) };
  if (EST) {
    for (const L of ['full', 'compact']) { const e = run(NEW, ['--hu-estimate', f, 'layout=' + L, 'threads=' + TH]); row[L] = { memMB: e.j.stats.memMB, compressed: e.j.stats.compressed, storage: e.j.storage, predictedPeakRssMiB: e.j.predictedPeakRssMiB }; }
    row.compactOverFullEstimate = +(row.compact.memMB / row.full.memMB).toFixed(4); rows.push(row); console.log(JSON.stringify(row)); continue;
  }
  const o = run(OLD, ['--hu-solve', f, 'old.husol', 'target=0', 'maxIter=30', 'checkEvery=10', 'threads=' + TH]);
  row.old = { nodes: o.j.stats.nodes, floats: o.j.stats.floats, compressed: o.j.stats.compressed, memMB: o.j.stats.memMB, measuredPeakRssMiB: o.j.processPeakRssMiB, secondsPerIteration: o.j.secondsPerIteration, solutionSha256: o.j.solution.sha256 };
  for (const L of ['full', 'compact']) {
    const e = run(NEW, ['--hu-estimate', f, 'layout=' + L, 'threads=' + TH]);
    const s = run(NEW, ['--hu-solve', f, 'new.husol', 'target=0', 'maxIter=30', 'checkEvery=10', 'threads=' + TH, 'layout=' + L]);
    const pred = e.j.predictedPeakRssMiB, meas = s.j.processPeakRssMiB;
    row[L] = { memMB: e.j.stats.memMB, storage: e.j.storage, predictedPeakRssMiB: pred, measuredPeakRssMiB: meas,
      relativeError: +((pred - meas) / meas).toFixed(4), within5pct: Math.abs(pred - meas) <= 0.05 * meas,
      memMBRelativeError: +((e.j.stats.memMB - meas) / meas).toFixed(4), secondsPerIteration: s.j.secondsPerIteration,
      solutionSha256: s.j.solution.sha256, sameSolutionAs536: s.j.solution.sha256 === row.old.solutionSha256 };
    fs.rmSync(path.join(WORK, 'new.husol'), { force: true });
  }
  fs.rmSync(path.join(WORK, 'old.husol'), { force: true });
  row.compactSavingMeasuredMiB = +(row.full.measuredPeakRssMiB - row.compact.measuredPeakRssMiB).toFixed(1);
  row.compactSavingPct = +(100 * row.compactSavingMeasuredMiB / row.full.measuredPeakRssMiB).toFixed(2);
  rows.push(row); console.log(JSON.stringify(row));
}
const res = { format: 'eightmax-537-hu-rss', tool: 'validation/5.37/S3/rss-537.cjs', threads: +TH, solve: EST ? 'none (--estimate-only)' : 'target=0 maxIter=30 checkEvery=10', builds: { new: bid(NEW), old: EST ? null : bid(OLD) }, rows,
  summary: EST ? { trees: rows.length, estimateOnly: true } : summarize(rows) };
fs.writeFileSync(OUT, JSON.stringify(res, null, 1) + '\n');
console.log(JSON.stringify(res.summary));
}
