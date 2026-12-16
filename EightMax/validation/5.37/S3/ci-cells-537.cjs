'use strict';
// EightMax 5.37 package S3 (m66-design 4 item 1): the 16 heads-up cells the B0 run (6.5 defaults, package M2) refused
// before allocating (hu-memory-refused, hu.memMiB 6000), for a CI runner with more memory than this machine (4096 MiB a
// process). "before" is the 5.36 estimate B0 recorded (stats.memMB of the flop tree of the cell). "afterProjected" is a
// PROJECTION, not a measurement: before times the compact/full ratio of --hu-estimate on the three large 16-bit flop
// trees of rss-537-estimates-large.json (m-e, m-f, m-g; every cell tree is above 4000 MB, so 16-bit).
// The EXACT before/after figures are BLOCKED (S3 review, MAJOR-2): the cell cfgs are not in the B0 record (it keeps only
// their cfgSha256), and no Workbench tool writes them: neither the coverage tool (tools/solver-coverage-0370m65.cjs)
// nor analysis/linked-analyzer.cjs / mwcli-bridge.cjs has an option to export the heads-up cfg of a cell. The missing
// piece is such an export (for example a coverage-tool option --dump-hu-cfgs DIR), a Workbench change (packages H/B),
// outside this solver tree. Once the cfgs exist, the CI job .github/workflows/hu-memory-537.yml (input cell_cfgs) runs
//   node validation/5.37/S3/rss-537.cjs --new MWCLI --old MWCLI536 --out cells.json --work DIR --trees "" --cfgdir CELLCFGS --estimate-only
// for the exact figures, and the same without --estimate-only on a runner with at least the full estimate plus 10 %.
// usage: node ci-cells-537.cjs --est validation/5.37/S3/rss-537-estimates-large.json --out validation/5.37/S3/ci-cells-537.json
const fs = require('node:fs'), path = require('node:path');
const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : undefined; };
const est = JSON.parse(fs.readFileSync(path.resolve(arg('est')), 'utf8'));
// B0: the durable record in the Workbench repository, dev-records-0.37.0-M6.6/b0/cov134-m65.md (branch
// workbench-0370-milestone-6.6, commit 67c11394, sha256 RECORD_SHA below), line "Heads-up DCFR memory refusals" (16 cells;
// the flop estimate of each, MiB); every figure below was checked against that line
const CELLS = [
  ['B:c6:100bb:flop:limped:facing-bet', 'flop', 13792.5], ['B:c6:100bb:river:limped:facing-bet', 'river', 13792.5],
  ['B:t8:25bb:river:limped:facing-bet', 'river', 8362.2], ['B:c8:100bb:flop:3bet:facing-bet', 'flop', 6819.2],
  ['B:c8:100bb:flop:limped:facing-bet', 'flop', 22668.7], ['B:c8:100bb:river:limped:facing-bet', 'river', 22668.7],
  ['B:c6:100bb:turn:single-raised:facing-bet', 'turn', 9033.2], ['B:c8:100bb:turn:single-raised:facing-bet', 'turn', 14837.7],
  ['B:c6:100bb:turn:limped:first', 'turn', 22668.7], ['B:t6:25bb:flop:limped:facing-bet', 'flop', 10299.6],
  ['B:c8:100bb:turn:limped:first', 'turn', 13792.5], ['C:c8:100bb:rake:flop-facing-bet', 'flop', 10879.5],
  ['B:c6:100bb:flop:single-raised:first', 'flop', 14837.7], ['B:c6:100bb:river:single-raised:first', 'river', 9033.2],
  ['B:c8:100bb:flop:single-raised:first', 'flop', 9033.2], ['B:c8:100bb:river:single-raised:first', 'river', 9033.2],
];
const ratios = est.rows.filter((r) => r.full.compressed).map((r) => ({ tree: r.tree, fullMB: r.full.memMB, compactMB: r.compact.memMB, ratio: r.compactOverFullEstimate }));
const lo = Math.min(...ratios.map((r) => r.ratio)), hi = Math.max(...ratios.map((r) => r.ratio));
const LIMIT = 6000, RECORD_SHA = '4b9233fd5a2a4dcb0c5b97c50913d24474ba82b90a80b88aeccedede0323e83f';
const cells = CELLS.map(([id, street, before]) => ({ id, street, beforeMiB: before, afterProjectedMiB: [+(before * lo).toFixed(1), +(before * hi).toFixed(1)],
  fitsHuMemMiB6000Projected: before * hi <= LIMIT, ciRunnerMiBForSolve: Math.ceil(before * 1.1 / 1024) * 1024 }));
const res = { format: 'eightmax-537-hu-ci-cells', tool: 'validation/5.37/S3/ci-cells-537.cjs', source: 'B0 run (package M2): hu-memory-refused, hu.memMiB 6000', record: { repository: 'Workbench', branch: 'workbench-0370-milestone-6.6', commit: '67c11394', path: 'dev-records-0.37.0-M6.6/b0/cov134-m65.md', sha256: RECORD_SHA },
  projection: 'afterProjectedMiB = beforeMiB x [min, max] of the compact/full --hu-estimate ratio of the 16-bit trees below; a projection, NOT a measurement',
  estimateBuild: est.builds.new, ratios, huMemMiB: LIMIT, cells,
  summary: { cells: cells.length, fitProjected: cells.filter((c) => c.fitsHuMemMiB6000Projected).length,
    smallestBeforeMiB: Math.min(...cells.map((c) => c.beforeMiB)), smallestAfterProjectedMiB: Math.min(...cells.map((c) => c.afterProjectedMiB[0])) },
  exactFigures: 'BLOCKED: the cell cfgs cannot be regenerated: no Workbench tool exports the heads-up cfg of a cell (the B0 record keeps only cfgSha256); needs a cfg export in the Workbench (e.g. coverage tool --dump-hu-cfgs DIR, packages H/B)',
  ci: 'not run here (each cell above 4096 MiB); CI job .github/workflows/hu-memory-537.yml, input cell_cfgs, once the cfgs exist (see the header of this tool)' };
fs.writeFileSync(path.resolve(arg('out')), JSON.stringify(res, null, 1) + '\n');
console.log(JSON.stringify(res.summary));
