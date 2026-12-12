// Counts the decision points of the 300-hand cross-check in tests/hand-replay-0370m64.test.cjs (same configurations).
const path = require('path'); const fs = require('fs');
const ROOT = process.argv[2];
const RH = require(path.join(ROOT, 'src', 'recorded-hand.js'));
const HR = require(path.join(ROOT, 'src', 'hand-replay.js'));
const TOOL = require(path.join(ROOT, 'tools', 'record-hands-0370m64.cjs'));
const allTrue = (o) => o !== null && Object.values(o).every((x) => x === true);
const src = fs.readFileSync(path.join(ROOT, 'tests', 'hand-replay-0370m64.test.cjs'), 'utf8');
const m = src.match(/const cfgs = (\[[\s\S]*?\n  \]);/); const cfgs = eval(m[1]);
const out = { tool: 'count of decision points, same configurations as tests/hand-replay-0370m64.test.cjs (cross-check test)', configs: [] };
let H = 0, P = 0, X = 0, replayFail = 0;
for (const c of cfgs) {
  const r = TOOL.recordHands(c); let h = 0, p = 0, x = 0;
  for (const rec of r.records) { h++; if (!HR.replayHand(rec).ok) replayFail++; for (const dp of HR.decisionPoints(rec)) { p++; if (!dp.ok || !allTrue(dp.crossCheck)) x++; } }
  out.configs.push({ format: c.format, seed: c.seed, mode: c.mode, extras: Object.keys(c).filter((k) => !['mode','format','seed','hands','style'].includes(k)), hands: h, decisionPoints: p, mismatches: x });
  H += h; P += p; X += x;
}
Object.assign(out, { hands: H, decisionPoints: P, mismatches: X, replayFailures: replayFail, formats: [...new Set(cfgs.map((c) => c.format))] });
console.log(JSON.stringify(out, null, 1));
