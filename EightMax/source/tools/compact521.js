'use strict';
// EightMax 5.21, fix 3 (validation/5.21/plan.json, "fix3 Compact grouping"): the memory and speed cost of Detailed
// against Compact on the shipped fixtures that use Compact, and whether Detailed fits the Fast preset.
//
//   node compact521.js <mwcli> <out.json> [--deals 200000] [--seeds 5211,5212,5213] [--fixtures id,...]
//
// (a) native: for variant 0 of every fixture whose spec uses Compact, mwcli trains the spec as shipped and the same
//     spec with Detailed grouping (groupKeys.abstraction and abstraction "detailed"; nothing else changed), one thread,
//     the same seeds (state.rng) for both, the given deals; read: rows, tableMiB, tablePeakBytes from mwcli's report,
//     and the wall seconds of the process (deals per second). The two groupings of a seed run back to back.
// (b) the page's Fast preset (1 deal per update, 1,000 updates, 48 MiB, JavaScript engine) with Detailed on the same
//     spot: the strategy MiB after 1,000 updates and whether the engine reached its memory limit.
// The fit rule of the plan is applied in the report: Detailed's table scaled linearly in rows from the measured deals to
// the fixture's largest study budget, at most 8,192 MiB.
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const EM = require('./loadlib'); for (const l of ['lib_runouts', 'lib_wide', 'lib_river', 'lib_river_ui']) require('../web/' + l);
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
const cli = a[0], out = a[1];
if (!cli || !out) { console.error('usage: node compact521.js <mwcli> <out.json> [--deals N] [--seeds a,b,c] [--fixtures id,...]'); process.exit(2); }
const deals = Number(opt('--deals', 200000)), seeds = opt('--seeds', '5211,5212,5213').split(',').map(Number);
const studies = path.join(__dirname, '..', 'studies');
const all = fs.readdirSync(studies).filter(f => f.endsWith('.emfix.json')).map(f => f.replace('.emfix.json', ''));
const fx = id => JSON.parse(fs.readFileSync(path.join(studies, id + '.emfix.json'), 'utf8').replace(/^﻿/, ''));
const ids = opt('--fixtures') ? opt('--fixtures').split(',') : all.filter(id => fx(id).variants[0].nativeSpec.groupKeys?.abstraction === 'compact');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'compact521-'));
const median = xs => { const s = xs.slice().sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
function train(spec, seed) {
  const f = path.join(tmp, 'spec.json'), st = path.join(tmp, 'state');
  fs.writeFileSync(f, JSON.stringify({ ...spec, state: { ...spec.state, rng: seed } }));
  const t0 = process.hrtime.bigint();
  const r = cp.spawnSync(cli, [f, String(deals), '1', st, '8192'], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const sec = Number(process.hrtime.bigint() - t0) / 1e9;
  if (r.status !== 0) return { error: (r.stderr || '').trim().slice(0, 300) };
  const j = JSON.parse(r.stdout); fs.rmSync(st, { force: true });
  return { seconds: sec, dealsPerSecond: j.trainingDeals / sec, rows: j.rows, tableMiB: j.tableMiB, tablePeakMiB: j.tablePeakBytes / 1048576, keys: j.handGroups?.keys ?? null, limitReached: !!j.limitReached };
}
const report = { tool: 'compact521.js', build: cp.spawnSync(cli, ['--build-id'], { encoding: 'utf8' }).stdout.trim(), deals, seeds, fixtures: {} };
for (const id of ids) {
  const f = fx(id), v = f.variants[0], spec = v.nativeSpec, largest = Math.max(...(f.study?.budgetsDeals || [deals]));
  const detailed = { ...spec, abstraction: 'detailed', groupKeys: { ...spec.groupKeys, abstraction: 'detailed' } };
  const runs = [];
  for (const s of seeds) { const c = train(spec, s), d = train(detailed, s); runs.push({ seed: s, compact: c, detailed: d }); console.error(`${id} seed ${s}: compact ${c.error || c.rows + ' rows ' + c.tableMiB + ' MiB ' + c.dealsPerSecond.toFixed(0) + '/s'}; detailed ${d.error || d.rows + ' rows ' + d.tableMiB + ' MiB ' + d.dealsPerSecond.toFixed(0) + '/s'}`); }
  const ok = runs.filter(r => !r.compact.error && !r.detailed.error);
  const e = report.fixtures[id] = { title: f.title, players: spec.n, street: !spec.board.length ? 'preflop' : spec.board.length === 3 ? 'flop' : spec.board.length === 4 ? 'turn' : 'river', largestBudgetDeals: largest, runs };
  if (ok.length) {
    e.memoryRatio = median(ok.map(r => r.detailed.tableMiB / r.compact.tableMiB));
    e.rowsRatio = median(ok.map(r => r.detailed.rows / r.compact.rows));
    e.speedRatio = median(ok.map(r => r.detailed.dealsPerSecond / r.compact.dealsPerSecond));
    e.detailedMiB = median(ok.map(r => r.detailed.tableMiB)); e.compactMiB = median(ok.map(r => r.compact.tableMiB));
    e.detailedProjectedMiB = e.detailedMiB * largest / deals;   // linear in rows: an upper estimate (tables grow sublinearly)
    e.fitsIn16GB = e.detailedProjectedMiB <= 8192;
  }
  // (b) the Fast preset in the page's JavaScript engine, Detailed
  try {
    const spot = { ...v.spot, precision: 'fast', batchDeals: 1, memoryMiB: 48, abstraction: 'detailed', maxIter: 1000 };
    const g = EM.MultiwayGame(EM.multiwaySpotConfig(spot)); const t0 = Date.now();
    while (g.iterations < 1000 && !g.limitReached) g.iterate(Math.min(50, 1000 - g.iterations));
    e.fastPreset = { updates: g.iterations, strategyMiB: g.strategyMiB, limitReached: g.limitReached, seconds: (Date.now() - t0) / 1000, fitsIn48MiB: !g.limitReached && g.strategyMiB <= 48 };
  } catch (err) { e.fastPreset = { error: err.message }; }
  console.error(`${id}: memory x${e.memoryRatio?.toFixed(2)}, speed x${e.speedRatio?.toFixed(2)}, projected ${e.detailedProjectedMiB?.toFixed(0)} MiB at ${largest} deals; fast preset ${JSON.stringify(e.fastPreset)}`);
}
const F = Object.values(report.fixtures);
report.rule = {
  fastPresetDetailedFitsEverywhere: F.every(e => e.fastPreset && e.fastPreset.fitsIn48MiB),
  detailedFitsIn16GB: Object.fromEntries(Object.entries(report.fixtures).map(([k, e]) => [k, e.fitsIn16GB])),
  medianMemoryRatio: median(F.filter(e => e.memoryRatio).map(e => e.memoryRatio)), medianSpeedRatio: median(F.filter(e => e.speedRatio).map(e => e.speedRatio))
};
fs.writeFileSync(out, JSON.stringify(report, null, 1) + '\n'); fs.rmSync(tmp, { recursive: true, force: true });
console.error('rule: ' + JSON.stringify(report.rule));
