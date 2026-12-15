#!/usr/bin/env node
'use strict';
// EightMax 5.36 compatibility suite (design 2.5): writes specs/*.spec.json, specs/*.req.json and suite.json.
// Fixture specs are copied verbatim from the release tree (studies/*.emfix.json variants[0].nativeSpec,
// validation/5.20 cash specs); the first-integration specs come from the Workbench translator
// (evidence/S/fi, made by evidence/S/make-first-integration-specs.cjs); the postflop specs are hand-built here
// and satisfy parseRules (mw.cpp): pre false, posted 0, ownAnte 0, anteOf 0, pot0 = common + sum(prior) + sum(folded),
// folded wagers <= max prior.
// Usage: node make-specs.cjs   (run from anywhere; writes next to this file). The committed specs are the suite's fixed
// inputs; expected.json was recorded from them, so re-running this file must reproduce them byte for byte.
const fs = require('node:fs'), path = require('node:path');
const HERE = __dirname, SPECS = path.join(HERE, 'specs');
// SRC: the release tree (this file is source/tests/compat/make-specs.cjs); FI: the first-integration specs the 6.4
// Workbench translator wrote (fi-default.spec.json, fi-light.spec.json, fi-specs.json), outside the release tree.
const SRC = process.env.EM_COMPAT_SRC || path.resolve(HERE, '../../..'), FI = process.env.EM_COMPAT_FI || null;   // required to regenerate: the folder of the fi-*.spec.json files (development evidence S/fi)
if (require.main === module && !FI) { process.stderr.write('make-specs: set EM_COMPAT_FI to the folder of the first-integration specs (fi-*.spec.json, fi-specs.json)\n'); process.exit(2); }
fs.mkdirSync(SPECS, { recursive: true });
const combo = (a, b) => { if (a > b) [a, b] = [b, a]; let s = 0; for (let i = 0; i < a; i++) s += 51 - i; return s + (b - a - 1); };
function rng(seed) { let x = seed >>> 0; return () => { x = (x + 0x6D2B79F5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// A deterministic weighted range: `count` combos that do not use a board card, weights 0.1..1.0 (non-uniform).
function range(board, count, seed, weights = true) {
  const r = rng(seed), dead = new Set(board), all = [];
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) if (!dead.has(a) && !dead.has(b)) all.push([combo(a, b), a, b]);
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  return all.slice(0, count).sort((p, q) => p[0] - q[0]).map(([id, a, b]) => [id, a, b, weights ? Math.round((0.1 + 0.9 * r()) * 100) / 100 : 1]);
}
const base = (n, board, hands, rules) => ({ protocol: 4, algorithm: 'external', engine: 'EightMax multiway', n, board, anteOf: new Array(n).fill(0), device: 'cpu', gpuMiB: 512,
  hands, rules, batchDeals: 1, weighting: 'linear', regretMatching: 'standard', actionStreams: 'shared', actionSeed: 1899539349,
  state: { rng: 1, actionRng: 1899539349, iterations: 0, trainingDeals: 0, stateVisits: 0 } });
function postflopRules(n, stacks, prior, folded, common, sizes) {
  const pot0 = common + prior.reduce((s, x) => s + x, 0) + folded.reduce((s, x) => s + x, 0);
  const top = Math.max(...prior); for (const f of folded) if (f > top) throw new Error('folded wager above max prior');
  return { stacks, prior, folded, common, pot0, ownAnte: new Array(n).fill(0), posted: new Array(n).fill(0), open: new Array(n).fill(true), pre: false, shove: false, noLimp: false, sizes };
}
const fixture = (file) => JSON.parse(fs.readFileSync(path.join(SRC, 'studies', file), 'utf8')).variants[0].nativeSpec;
const cases = [];
function add(id, spec, train, requests, note) {
  const file = id + '.spec.json'; fs.writeFileSync(path.join(SPECS, file), JSON.stringify(spec));
  const reqs = requests.map((q, i) => { const rf = id + '.' + q.verb.slice(2) + i + '.req.json'; fs.writeFileSync(path.join(SPECS, rf), JSON.stringify(q.body)); return { verb: q.verb, file: rf, label: q.label }; });
  cases.push({ id, spec: 'specs/' + file, train, requests: reqs, note });
}
const node = (body, label) => ({ verb: '--node', body, label });
const ev = (body, label) => ({ verb: '--ev', body, label });
const gain = (body, label) => ({ verb: '--gain', body, label });
const ranges = (body, label) => ({ verb: '--ranges', body, label });   // 5.36 only (not in expected.json of 5.35)

// 1. AKQ river (notes A 9.1; studies/known-akq-river.emfix.json)
add('akq-river', fixture('known-akq-river.emfix.json'), { deals: 100000, threads: 2, memMiB: 64 }, [
  node({ path: [1] }, 'seat 1 facing all-in'), node({ path: [] }, 'root'),
  ev({ path: [1], hands: [0], range: true, method: 'exact' }, 'exact EV at [1]'), gain({ method: 'exact' }, 'exact gain'), gain({ method: 'exact-hu' }, 'exact-hu gain')], 'closed-form river game');
// 2. ICM fixture icm8-bb-call-small
add('icm8-bb-call-small', fixture('icm8-bb-call-small.emfix.json'), { deals: 200000, threads: 2, memMiB: 256 }, [
  node({ path: [1, 0] }, 'BB facing BTN jam'), node({ path: [], rangeSeat: 0 }, 'root BTN'),
  ev({ path: [1, 0], hands: [3], method: 'exact' }, 'exact ICM EV'), ev({ path: [1, 0], hands: [3], method: 'exact', utility: 'chip' }, 'exact chip EV'),
  gain({ method: 'exact' }, 'exact gain')], 'ICM payoff');
// 3. btn25-open (3 seats, compact, full ranges)
add('btn25-open', fixture('btn25-open.emfix.json'), { deals: 100000, threads: 2, memMiB: 1024 }, [
  node({ path: [1], rangeSeat: 1 }, 'SB facing open'), node({ path: [1, 0], rangeSeat: 2 }, 'BB facing open'),
  ev({ path: [1, 0], hands: [1152, 862], method: 'sampled', samples: 4000, seed: 7, threads: 2, timeLimitMs: 600000 }, 'sampled EV BB'),
  gain({ method: 'sampled', seed: 5, samples: 128, reachSamples: 1000, threads: 2, futureActions: 'sample', timeLimitMs: 600000 }, 'sampled gain')], 'preflop root, compact');
// 4/5. first-integration default and light menus (Workbench translator), 100,000 deals
for (const preset of ['default', 'light']) {
  const spec = JSON.parse(fs.readFileSync(path.join(FI, 'fi-' + preset + '.spec.json'), 'utf8'));
  const info = JSON.parse(fs.readFileSync(path.join(FI, 'fi-specs.json'), 'utf8')).specs[preset];
  add('fi-' + preset, spec, { deals: 100000, threads: 2, memMiB: 1024 }, [
    node({ path: info.path, rangeSeat: spec.n - 1 }, 'hero BB node'), node({ path: info.path.concat([1]), board: [47, 25, 14], rangeSeat: spec.n - 1 }, 'flop after BB call'),
    ev({ path: info.path, hands: [info.heroRangeIndex], method: 'sampled', samples: 4000, seed: 7, threads: 2, timeLimitMs: 600000 }, 'sampled EV hero'),
    gain({ method: 'sampled', seed: 5, samples: 128, reachSamples: 1000, threads: 2, futureActions: 'sample', timeLimitMs: 600000, path: info.path, seats: [spec.n - 1] }, 'sampled gain at hero node')], '6.4 first-integration spot');
}
// 6. flop-rooted HU, weighted (non-uniform) ranges, exact cards. Board Ks 8d 5h.
{
  const board = [47, 25, 14];
  const sizes = { 3: { cap: 2, bets: [[2, 0.5]], raises: [[0, 0]] }, 4: { cap: 1, bets: [[2, 0.66]], raises: [] }, 5: { cap: 1, bets: [[2, 0.75]], raises: [] } };
  const spec = base(2, board, [range(board, 60, 11), range(board, 60, 12)], postflopRules(2, [19.4, 19.4], [5.5, 5.5], [1], 0.5, sizes));
  const blockTurn = spec.hands[0][0][1];   // a turn card that blocks hand 0 of seat 0
  add('flop-hu-weighted', spec, { deals: 200000, threads: 2, memMiB: 1024 }, [
    node({ path: [], rangeSeat: 0 }, 'flop root seat 0'), node({ path: [0], rangeSeat: 1 }, 'seat 1 after check'),
    node({ path: [0, 0], board: [blockTurn], rangeSeat: 0 }, 'turn node, blocked hands'),
    ev({ path: [], hands: [0, 1, 2], method: 'sampled', samples: 4000, seed: 3, threads: 2, timeLimitMs: 600000 }, 'sampled EV root'),
    gain({ method: 'exact-hu' }, 'exact-hu gain')], 'postflop root, weighted ranges');
}
// 7. turn-rooted 3-way. Board Ah 9c 6d 2s.
{
  const board = [50, 28, 17, 3];
  const sizes = { 4: { cap: 1, bets: [[2, 0.66]], raises: [] }, 5: { cap: 1, bets: [[2, 0.75]], raises: [] } };
  const spec = base(3, board, [range(board, 40, 21), range(board, 40, 22), range(board, 40, 23)], postflopRules(3, [16, 16, 12], [9, 9, 9], [2.5], 1.2, sizes));
  add('turn-3way', spec, { deals: 200000, threads: 2, memMiB: 1024 }, [
    node({ path: [], rangeSeat: 0 }, 'turn root'), node({ path: [1], rangeSeat: 1 }, 'seat 1 facing bet'), node({ path: [0, 0, 0], board: [40], rangeSeat: 2 }, 'river after checks'),
    ev({ path: [1], hands: [0, 5], method: 'sampled', samples: 4000, seed: 9, threads: 2, timeLimitMs: 600000 }, 'sampled EV'),
    gain({ method: 'sampled', seed: 5, samples: 2000, timeLimitMs: 600000 }, 'sampled gain')], 'postflop 3-way');
}
// 8. river-rooted HU. Board Qs Jh 7c 4d 2h.
{
  const board = [43, 38, 20, 9, 2];
  const sizes = { 5: { cap: 2, bets: [[2, 0.5], [2, 1]], raises: [[0, 0]] } };
  const spec = base(2, board, [range(board, 80, 31), range(board, 80, 32)], postflopRules(2, [30, 30], [10, 10], [], 0, sizes));
  add('river-hu', spec, { deals: 200000, threads: 2, memMiB: 512 }, [
    node({ path: [], rangeSeat: 0 }, 'river root'), node({ path: [2], rangeSeat: 1 }, 'facing pot bet'),
    ev({ path: [2], hands: [0, 1, 2, 3], range: true, method: 'exact' }, 'exact EV'), gain({ method: 'exact' }, 'exact gain'), gain({ method: 'exact-hu' }, 'exact-hu gain')], 'river HU');
}
// 9. cash straddle (protocol 5), validation/5.20/windows/cash/specs/b4-pf4-straddle-300.json
{
  const spec = JSON.parse(fs.readFileSync(path.join(SRC, 'validation/5.20/windows/cash/specs/b4-pf4-straddle-300.json'), 'utf8'));
  add('cash-straddle', spec, { deals: 50000, threads: 2, memMiB: 512 }, [
    node({ path: [], rangeSeat: 1 }, 'root'), node({ path: [2], rangeSeat: 1 }, 'facing straddle raise'),
    ev({ path: [2], hands: [0, 1], method: 'sampled', samples: 4000, seed: 7, threads: 2, timeLimitMs: 600000 }, 'sampled EV'),
    gain({ method: 'sampled', seed: 5, samples: 128, reachSamples: 1000, threads: 2, futureActions: 'sample', timeLimitMs: 600000 }, 'sampled gain')], 'cash-5.20-v1 straddle');
}
// 10. deal streams, batchDeals 8 (first-integration light menus, deal stream)
{
  const spec = JSON.parse(fs.readFileSync(path.join(FI, 'fi-light.spec.json'), 'utf8')); spec.actionStreams = 'deal'; spec.batchDeals = 8;
  const info = JSON.parse(fs.readFileSync(path.join(FI, 'fi-specs.json'), 'utf8')).specs.light;
  add('deal-stream-b8', spec, { deals: 20000, threads: 2, memMiB: 1024 }, [
    node({ path: info.path, rangeSeat: spec.n - 1 }, 'hero BB node'),
    ev({ path: info.path, hands: [info.heroRangeIndex], method: 'sampled', samples: 4000, seed: 7, threads: 2, timeLimitMs: 600000 }, 'sampled EV')], 'actionStreams deal, batchDeals 8 (20,000 updates = 160,000 deals)');
}
// --ranges checks (5.36 only; run-compat.cjs --ranges): reach of every hand of every listed seat == --node reach.
{
  const fiD = JSON.parse(fs.readFileSync(path.join(FI, 'fi-specs.json'), 'utf8')).specs.default, fiL = JSON.parse(fs.readFileSync(path.join(FI, 'fi-specs.json'), 'utf8')).specs.light;
  const flop = JSON.parse(fs.readFileSync(path.join(SPECS, 'flop-hu-weighted.spec.json'), 'utf8')), blockTurn = flop.hands[0][0][1];
  const R = [
    { case: 'akq-river', label: 'akq facing all-in', request: { path: [1] } },
    { case: 'icm8-bb-call-small', label: 'icm BB node all seats', request: { path: [1, 0] } },
    { case: 'btn25-open', label: 'btn25 preflop root', request: { path: [] } },
    { case: 'btn25-open', label: 'btn25 BB node all seats', request: { path: [1, 0] } },
    { case: 'fi-default', label: 'fi default hero node all seats', request: { path: fiD.path } },
    { case: 'fi-default', label: 'fi default flop after call', request: { path: fiD.path.concat([1]), board: [47, 25, 14] }, expectBlocked: true },
    { case: 'fi-default', label: 'fi default flop after call then flop action (missing rows)', request: { path: fiD.path.concat([1, 0]), board: [47, 25, 14] }, expectBlocked: true, expectUniform: true },
    { case: 'fi-light', label: 'fi light hero node seats 0 and 3', request: { path: fiL.path, seats: [0, 3] } },
    { case: 'flop-hu-weighted', label: 'flop root', request: { path: [] } },
    { case: 'flop-hu-weighted', label: 'flop check bet', request: { path: [0, 1] } },
    { case: 'flop-hu-weighted', label: 'turn blocked', request: { path: [0, 0], board: [blockTurn] }, expectBlocked: true },
    { case: 'turn-3way', label: 'turn bet seats 1 2', request: { path: [1], seats: [1, 2] } },
    { case: 'turn-3way', label: 'river after checks', request: { path: [0, 0, 0], board: [40] }, expectBlocked: true },
    { case: 'river-hu', label: 'river facing pot bet', request: { path: [2] } },
    { case: 'cash-straddle', label: 'cash facing raise', request: { path: [2] } },
    { case: 'deal-stream-b8', label: 'deal stream hero node', request: { path: fiL.path } },
  ];
  fs.writeFileSync(path.join(HERE, 'ranges.json'), JSON.stringify({ format: 'eightmax-compat-ranges', version: 1, cases: R }, null, 1) + '\n');
}
fs.writeFileSync(path.join(HERE, 'suite.json'), JSON.stringify({ format: 'eightmax-compat-suite', version: 1, design: 'm65-design.md 2.5', cases }, null, 1) + '\n');
console.log(cases.map((c) => c.id + ' ' + c.requests.length).join('\n'));
