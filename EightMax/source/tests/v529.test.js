// EightMax 5.29 (release-5.29/plan-5.29.json): three-way pots.
//   item 7   three-5.29-v1: the eight pots and 64 flops of the plan, the specs of the native engine, the solves and the
//            per-hand values of the first seat to act (tools/pf529.js prep and run; the PC kit tools/kit529, pc529.js)
//   item 8   pf-5.29-3w-v1: the 5.18 chart model with one correction in three-way pots (cfg.first3); P29 (a, b, c);
//            the fit F8 and the held-out test H8 on synthetic values generated from the model at a known lambda
//   item 9   S9: which library is shown first, and the statement about SB three-way calls
//   EM_TEST_OLD528_SRC=<the source folder of release 5.28> enables the comparison of every other chart model with 5.28.
//   EM_TEST_MWCLI=<a Linux mwcli of this build> enables the solve of one flop by tools/pf529.js run.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const src = path.join(__dirname, '..'), root = path.join(src, '..');
const pf = require('../tools/pf529.js'), P19 = require('../tools/pf519.js');
const EM = globalThis.EM;
const old528 = process.env.EM_TEST_OLD528_SRC, oldSkip = !(old528 && fs.existsSync(path.join(old528, 'web/lib_deep.js'))) && 'EM_TEST_OLD528_SRC (the 5.28 source folder) is not set';
const mwcli = process.env.EM_TEST_MWCLI, mwSkip = !(mwcli && fs.existsSync(mwcli)) && 'EM_TEST_MWCLI is not set';
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'em529-'));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const planFile = [path.join(root, 'plan-5.29.json'), path.join(root, 'release-5.29/plan-5.29.json')].find(f => fs.existsSync(f));
const NC = 169, pi = EM.initPushFoldTables().pi;

test('5.29: the version is 5.29 and the plan is in the release folder, written before measuring, with amendment 1 (the budget a flop and the action streams, written after the pipeline check) and no other', () => {
  assert.ok(['5.29', '5.30', '5.31', '5.32', '5.33', '5.34', '5.35', '5.36', '5.37', '5.38'].includes(fs.readFileSync(path.join(src, 'VERSION'), 'utf8').trim()));   // 5.30: the version is 5.30
  assert.ok(planFile, 'plan-5.29.json'); const plan = J(planFile);
  assert.equal(plan.release, '5.29'); assert.match(plan.writtenBeforeMeasuring, /before any flop of the eight pots/);
  assert.equal(plan.amendments.length, 1); const a = plan.amendments[0];
  assert.equal(a.n, 1); assert.match(a.disclosure, /^Written AFTER the pipeline check/); assert.match(a.change, /^100,000,000 sampled deals a flop/); assert.match(a.change, /actionStreams 'deal'/);
  assert.match(a.unchanged, /every statistic, rule and threshold of C7, P29, F8, H8 and S9/);
  assert.equal(pf.DEALS, 100000000);
});

test('5.29 item 7: the eight pots of tools/pf529.js are those of the plan, and each is a three-way pot of its shipped 5.18 chart with the plan\'s text', () => {
  const plan = J(planFile).item7_measure.pots;
  assert.equal(pf.POTS.length, 8);
  pf.POTS.forEach((p, i) => { const q = plan[i]; assert.equal(p.p, q.p); assert.equal(p.n + '-max ' + p.S + ' bb', q.chart); assert.equal(p.caller, q.caller); assert.equal(p.key, q.key); assert.equal(p.text, q.text); assert.equal(p.set, q.set); });
  // the half fraction: a pot is a fit pot iff it has an even number of factors at the second level (8 seats, 40 bb, in position)
  for (const p of pf.POTS) assert.equal(p.set, ((p.n === 8) + (p.S === 40) + (p.caller !== 'SB')) % 2 === 0 ? 'fit' : 'held-out', 'pot ' + p.p);
  for (const p of pf.POTS) {
    const m = pf.chart(p.n, p.S), { nd } = pf.potAt(m, p.key), order = pf.orderOf(m, nd);
    assert.equal(nd.players.length, 3); assert.ok(!nd.allIn);
    assert.equal(nd.line.filter(e => e.kind !== 0).map(e => m.positions[e.x] + ' ' + e.label).join(', '), p.text);
    assert.equal(m.positions[order[0]], p.caller === 'SB' ? 'SB' : 'BB', 'pot ' + p.p + ': the first seat to act after the flop');
  }
});

test('5.29 item 7: kit529/flops.json is the draw of the plan (64 distinct flops by weight, seed 5290001; draws 1-32 set F, 33-64 set H)', () => {
  const k = J(path.join(src, 'tools/kit529/flops.json')), d = pf.drawFlops();
  assert.deepEqual(k, JSON.parse(JSON.stringify(d)));
  assert.equal(k.seed, 5290001); assert.equal(k.flops.length, 64); assert.equal(new Set(k.flops.map(f => f.text)).size, 64);
  k.flops.forEach((f, j) => { assert.equal(f.draw, j + 1); assert.equal(f.set, j < 32 ? 'F' : 'H'); });
});

test('5.29 item 7: prep writes the specs of the 5.26 method (external sampling, Ranked groups, 32 deals per update, the plan\'s streets) with the per-deal action streams and the budget of amendment 1, and refuses a key the chart does not have', () => {
  assert.equal(pf.DEALS, 100000000);
  const dir = tmp(); pf.prep(dir, path.join(src, 'tools/kit529/flops.json'), 'one');
  for (const p of pf.POTS) {
    const meta = J(path.join(dir, 'pot-' + p.p, 'meta.json')), spec = J(path.join(dir, 'pot-' + p.p, 'spec-0.json'));
    assert.equal(meta.method, 'three-5.29-v1'); assert.equal(meta.flops.length, 1); assert.equal(meta.flopSet, p.set === 'fit' ? 'F' : 'H');
    assert.equal(spec.algorithm, 'external'); assert.equal(spec.abstraction, 'ranked'); assert.equal(spec.batchDeals, 32); assert.equal(spec.actionStreams, 'deal'); assert.equal(spec.hands.length, 3);
    // classes enter with reach >= 0.001 and weight max(0.01, reach)
    const rF = meta.reach[meta.first]; for (const h of spec.hands[0]) { const r = rF[EM.CLS[h[0]]]; assert.ok(r >= 0.001); assert.ok(Math.abs(h[3] - Math.max(0.01, r)) < 1e-6); }
  }
  const bad = { ...pf.POTS[0], key: '2:Raise 2|4:Call 1.5' };
  assert.throws(() => pf.potAt(pf.chart(6, 25), bad.key + '|9:Call 1'), /the chart has no pot/);
});

// ---------------- item 8: the chart model ----------------
const base = (n, S) => ({ ...(n === 6 ? EM.DEEP_LIB6 : EM.DEEP_LIB).base, stack: S });
test('5.29 item 8: pf-5.29-3w-v1 needs first3 in [-3, 3], refuses ICM, and first3 needs the model; the other models are named in the refusal of an unknown one', () => {
  assert.equal(EM.DEEP_MODEL29, 'pf-5.29-3w-v1');
  const m = EM.DeepTree({ ...base(6, 25), model: 'pf-5.29-3w-v1', first3: 0.4 }); assert.equal(m.model, 'pf-5.29-3w-v1'); assert.equal(m.first3, 0.4);
  assert.throws(() => EM.DeepTree({ ...base(6, 25), model: 'pf-5.29-3w-v1' }), /needs first3, a number from -3 to 3/);
  for (const x of [3.01, -3.5, '0.4', NaN]) assert.throws(() => EM.DeepTree({ ...base(6, 25), model: 'pf-5.29-3w-v1', first3: x }), /needs first3/);
  assert.throws(() => EM.DeepTree({ ...base(6, 25), first3: 0.4 }), /first3 needs model "pf-5.29-3w-v1"/);
  assert.throws(() => EM.DeepTree({ ...base(6, 25), model: 'pf-5.29-3w-v1', first3: 0.4, icm: { payouts: [50, 30, 20] } }), /ICM is not available with model "pf-5.29-3w-v1"/);
  assert.throws(() => EM.DeepTree({ ...base(6, 25), model: 'pf-9.99' }), /pf-5\.19-v1, pf-5\.29-3w-v1, cash-5\.20-v1 and cash-5\.28-pt-v1/);
  // the 5.18 rules of the library: at most 3 players in a pot, no cold call beyond the 5.18 rule (maxIn and cold are refused for the model as for 5.18 charts)
  const d = EM.DeepTree(base(6, 25)); assert.equal(m.nodes.length, d.nodes.length);
});

test('5.29 item 8: the correction moves only the first seat to act in three-way pots: its share falls as first3 rises, the others\' rise; heads-up pots keep their estimate', () => {
  const m0 = pf.chart(6, 25), pot = pf.POTS[0], { nd, reach } = pf.potAt(m0, pot.key), order = pf.orderOf(m0, nd);
  const at = (lam) => { const t = EM.DeepTree({ ...base(6, 25), model: 'pf-5.29-3w-v1', first3: lam }); const x = t.nodes.find(q => q.id === nd.id); return t.estShare3(x.id, reach); };
  const mean = (v, p) => { let s = 0, w = 0; for (let h = 0; h < NC; h++) { const r = reach[p][h] * pi[h]; s += r * v[p][h]; w += r; } return s / w; };
  const a = at(-0.3), b = at(0), c = at(0.3);
  assert.ok(mean(a, order[0]) > mean(b, order[0]) && mean(b, order[0]) > mean(c, order[0]), 'first seat');
  for (const p of order.slice(1)) assert.ok(mean(a, p) < mean(b, p) && mean(b, p) < mean(c, p), 'seat ' + p);
  const e0 = m0.estShare3(nd.id, reach); for (const p of order) for (let h = 0; h < NC; h++) assert.equal(b[p][h], e0[p][h]);
  // a heads-up pot: estShare of the model at 0.5 equals that of 5.18
  let hu = null; P19.visit(m0, (q, r) => { if (!hu && q.type === 2 && !q.allIn && q.players.length === 2) hu = { q, r }; });
  const t = EM.DeepTree({ ...base(6, 25), model: 'pf-5.29-3w-v1', first3: 0.5 });
  for (const y of hu.q.players) assert.deepEqual(Array.from(t.estShare(hu.q.id, hu.r)[y]), Array.from(m0.estShare(hu.q.id, hu.r)[y]), 'seat ' + y);
});

test('5.29 item 8 P29 (a, b, c) on six-max 25 bb: first3 = 0 is the 5.18 model (estShare3 and the shipped chart\'s bytes); at 0.5 the trained three-way values are those of estShare3', { timeout: 600000 }, () => {
  const r = pf.p29(null, [[6, 25]]);
  assert.ok(r.a.pots >= 20 && r.a.largest <= 1e-15, JSON.stringify(r.a)); assert.ok(r.b.pots >= 20 && r.b.largest <= 1e-12, JSON.stringify(r.b));
  assert.equal(r.c.length, 1); assert.equal(r.c[0].identicalToShipped518, true); assert.equal(r.pass, true);
});

const OLD_LIBS = { 'lib_deeplib.js': '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383', 'lib_deeplib6.js': '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65', 'lib_deeplib519.js': '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582', 'lib_deeplib520.js': '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce', 'lib_deeplib528.js': '563694e62909feb2fcc67ad593382b149c4079bd2ac7d31943b64c83895fd928' };
test('5.29: the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes; no library 5.29 is shipped (5.18 stays first until the PC results return)', () => {
  for (const [f, h] of Object.entries(OLD_LIBS)) assert.equal(sha(fs.readFileSync(path.join(src, 'web', f))), h, f);
  assert.ok(!fs.existsSync(path.join(src, 'web/lib_deeplib529.js')));
  const build = fs.readFileSync(path.join(src, 'tools/build.js'), 'utf8'); assert.ok(!build.includes('lib_deeplib529'));
});

const MODELS = `process.env.EXTRA_LIBS = 'lib_deep.js'; const EM = require(process.argv[1] + '/tools/loadlib.js'), crypto = require('crypto'), out = {};
const cfgs = { '5.18 6x25': { n: 6, stack: 25, ...EM.MTT_ANTE }, '5.18 8x40': { n: 8, stack: 40, ...EM.MTT_ANTE }, 'pf-5.19-v1 8x25': { n: 8, stack: 25, ...EM.MTT_ANTE, model: 'pf-5.19-v1' },
  'cash-5.20-v1 6x100': { n: 6, stack: 100, model: 'cash-5.20-v1', rake: { rate: 0.05, cap: 3 } }, 'cash-5.20-v1 straddle': { n: 6, stack: 100, model: 'cash-5.20-v1', straddle: true, rake: { rate: 0.05, cap: 3 } },
  'cash-5.28-pt-v1 8x100': { n: 8, stack: 100, model: 'cash-5.28-pt-v1', rake: { rate: 0.05, cap: 3 } }, 'icm 6x15': { n: 6, stack: 15, ...EM.MTT_ANTE, icm: { payouts: [50, 30, 20] } } };
for (const [k, c] of Object.entries(cfgs)) { try { const m = EM.DeepTree(c); m.iterate(60); out[k] = crypto.createHash('sha256').update(m.pack()).digest('hex'); } catch (e) { out[k] = 'error: ' + e.message; } }
process.stdout.write(JSON.stringify(out));`;
test('5.29 B0 against 5.28: every chart model of 5.28 trains to the same bytes (60 iterations)', { skip: oldSkip, timeout: 600000 }, () => {
  const run = (s) => { const r = cp.spawnSync(process.execPath, ['-e', MODELS, s], { encoding: 'utf8', maxBuffer: 1 << 26 }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
  const a = run(old528), b = run(src); assert.deepEqual(b, a);
  for (const [k, v] of Object.entries(b)) assert.ok(!v.startsWith('error'), k + ': ' + v);
});

// ---------------- items 8 and 9: the decision path on synthetic values ----------------
// values generated from pf-5.29-3w-v1 at a known lambda per pot (lambda null: the pot keeps lambda 0), with flop noise;
// they test the code of the rules, never the rules' outcome on the real solves
function synth(dir, lamOf, seed) {
  pf.prep(dir, path.join(src, 'tools/kit529/flops.json'));
  const rnd = pf.mulberry32(seed), gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  for (const pot of pf.POTS) {
    const d = path.join(dir, 'pot-' + pot.p), meta = J(path.join(d, 'meta.json')), E = pf.estimateAt(meta, lamOf(pot));
    meta.flops.forEach((_, f) => {
      const spec = J(path.join(d, 'spec-' + f + '.json')), shift = 0.02 * gauss();
      for (const tag of ['half', 'full']) fs.writeFileSync(path.join(d, 'ev-' + f + '-' + tag + '.json'), JSON.stringify({ hands: spec.hands[0].map(h => ({ cards: [h[1], h[2]], mixed: meta.pot * (E[EM.CLS[h[0]]] + shift + 0.05 * gauss() + (tag === 'half' ? 0.002 * gauss() : 0)), stdErr: 0.01 })) }));
    });
  }
}
const quiet = () => {};
test('5.29 items 8 and 9 on synthetic values at lambda 0.3: C7 CONSISTENT, F8 finds lambda near 0.3, H8 PASSES, S9 shows library 5.29 first; the tables and summary.txt are written', { timeout: 900000 }, () => {
  const dir = tmp(); synth(dir, () => 0.3, 11);
  const o = pf.report(dir, false, quiet, [[6, 25]]);
  assert.equal(o.pots.length, 8); assert.ok(o.pots.every(r => r.convergence.converged && r.flops === 32));
  assert.equal(o.C7.verdict, 'CONSISTENT'); assert.ok(o.C7.pooledBias < 0 && o.C7.pooledCI[1] < 0);
  assert.equal(o.P29.pass, true);
  assert.ok(Math.abs(o.F8.lambda - 0.3) < 0.05, 'lambda_hat ' + o.F8.lambda); assert.ok(o.F8.lambdaCI[0] <= o.F8.lambda && o.F8.lambda <= o.F8.lambdaCI[1]); assert.equal(o.F8.atBoundary, false);
  assert.equal(o.H8.verdict, 'PASS'); assert.equal(o.H8.positive, '4 of 4');
  assert.match(o.S9.verdict, /^library 5\.29 \(pf-5\.29-3w-v1 at lambda 0\.\d{4}\) is shown first$/);
  const rc = J(path.join(dir, 'three-range-change.json')); assert.equal(rc.charts.length, 1); assert.ok(rc.charts[0].sbFacingOpen.base.CO.call > rc.charts[0].sbFacingOpen.corrected.CO.call, 'a positive lambda narrows the SB call');
  const s = fs.readFileSync(path.join(dir, 'summary.txt'), 'utf8'); for (const k of ['C7: pooled bias', 'P29: PASS', 'F8: lambda_hat', 'H8: pooled D', 'SB calling range', 'S9: library 5.29']) assert.ok(s.includes(k), k);
  assert.ok(!/% of GTO|percent of GTO/i.test(s));
});

test('5.29 items 8 and 9 on synthetic values: with no bias C7 is NOT CONSISTENT and nothing is fitted; with a bias in the SB pots only, 5.18 stays first and the report says SB three-way calls are too wide', { timeout: 900000 }, () => {
  const d0 = tmp(); synth(d0, () => 0, 12);
  const a = pf.report(d0, false, quiet, [[6, 25]]);
  assert.equal(a.C7.verdict, 'NOT CONSISTENT'); assert.equal(a.F8, undefined); assert.equal(a.H8, undefined); assert.equal(a.S9.verdict, 'library 5.18 stays first'); assert.equal(a.S9.sbThreeWayCallsTooWide, false);
  const d1 = tmp(); synth(d1, (p) => (p.caller === 'SB' ? 0.3 : -0.3), 13);
  const b = pf.report(d1, false, quiet, [[6, 25]]);
  assert.equal(b.C7.verdict, 'NOT CONSISTENT'); assert.ok(b.C7.sbCallerPooled.ci[1] < 0);
  assert.equal(b.S9.verdict, 'library 5.18 stays first'); assert.equal(b.S9.sbThreeWayCallsTooWide, true); assert.match(b.S9.statement, /SB three-way calls in the 5\.18 charts are too wide/);
  assert.ok(fs.readFileSync(path.join(d1, 'summary.txt'), 'utf8').includes('SB three-way calls in the 5.18 charts are too wide'));
});

test('5.29 item 7: an incomplete run or one with fewer than the plan\'s 32 flops a pot gives no verdict', () => {
  const dir = tmp(); synth(dir, () => 0.3, 14);
  for (const f of fs.readdirSync(path.join(dir, 'pot-8'))) if (f.startsWith('ev-')) fs.rmSync(path.join(dir, 'pot-8', f));
  const o = pf.report(dir, false, quiet, []);
  assert.match(o.C7.verdict, /^NO VERDICT: 7 of 8 pots have values/); assert.match(o.S9.verdict, /^NO VERDICT/);
  // one flop a pot (the pipeline check of the development machine): no verdict either
  const d1 = tmp(); pf.prep(d1, path.join(src, 'tools/kit529/flops.json'), 'one');
  for (const pot of pf.POTS) { const d = path.join(d1, 'pot-' + pot.p), meta = J(path.join(d, 'meta.json')), spec = J(path.join(d, 'spec-0.json'));
    for (const tag of ['half', 'full']) fs.writeFileSync(path.join(d, 'ev-0-' + tag + '.json'), JSON.stringify({ hands: spec.hands[0].map(h => ({ cards: [h[1], h[2]], mixed: meta.pot * 0.1, stdErr: 0.01 })) })); }
  const q = pf.report(d1, false, quiet, []);
  assert.equal(q.pots.length, 8); assert.match(q.C7.verdict, /^NO VERDICT: a check with 1 flop\(s\) a pot \(the plan has 32\)/); assert.match(q.S9.verdict, /^NO VERDICT \(not the plan's 32 flops a pot\)/);
});

// ---------------- the PC kit ----------------
const ROOT_BAT = (name) => fs.readFileSync(path.join(root, name)).toString('latin1');
test('5.29 kit: the launcher, its PowerShell script and pc529.js: Node.js pinned by SHA-256, the thread limit, at most 6 solves at a time, resumable, the runtime estimate, the one file to send back', () => {
  const bat = ROOT_BAT('Run 5.29 three-way check on this PC.bat'), ps = fs.readFileSync(path.join(src, 'tools/kit529/run.ps1'), 'utf8'), pc = fs.readFileSync(path.join(src, 'tools/pc529.js'), 'utf8');
  assert.ok(!bat.replace(/\r\n/g, '').includes('\n'), 'CRLF');
  for (const k of ['source\\tools\\kit529\\run.ps1', 'EightMax-5.29-pc-results.zip', 'echo   Thread limit: by default half of the logical processors.', 'Resumable', 'hours', 'if not defined EIGHTMAX_NO_PAUSE pause']) assert.ok(bat.includes(k), k);
  assert.ok(ps.includes("$NodeSha = '4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3'") && ps.includes("$NodeVer = 'v22.23.5'") && ps.includes('source\\tools\\pc529.js'));
  assert.ok(/param\([^)]*\[string\]\$Threads = ''\)/.test(ps) && ps.includes('$limit = Set-EightMaxThreadLimit $Threads'));
  assert.ok(ps.includes("$_.Name -notlike 'state-*'"), 'the states are not sent back');
  assert.ok([...ps].every(c => c.charCodeAt(0) < 128), 'ASCII');
  assert.ok(pc.includes('const JOBS = Math.max(1, Math.min(6, Math.floor(LIMIT / 2))), THREADS = Math.max(1, Math.floor(LIMIT / JOBS));'));
  for (let N = 1; N <= 64; N++) { const j = Math.max(1, Math.min(6, Math.floor(N / 2))), t = Math.max(1, Math.floor(N / j)); assert.ok(j <= 6 && j * t <= Math.max(N, 1)); }
  assert.ok(pc.includes("runtime estimate for the ") && pc.includes("step('prep'") && pc.includes("step('solve'") && pc.includes("step('report'"));
});

test('5.29 item 7: pf529 run solves a flop with mwcli (tiny budget), writes the half and full values, deletes the states, and a rerun does nothing', { skip: mwSkip, timeout: 600000 }, async () => {
  const dir = tmp(); pf.prep(dir, path.join(src, 'tools/kit529/flops.json'), 'quick');
  const lines = []; await pf.run(dir, mwcli, { deals: 64000, jobs: 1, threads: 1, samples: 20, log: (s) => lines.push(s) });
  const d = path.join(dir, 'pot-1'), files = fs.readdirSync(d);
  assert.ok(files.includes('ev-0-half.json') && files.includes('ev-0-full.json'), files.join(' ')); assert.ok(!files.some(f => f.startsWith('state-')), files.join(' '));
  const h = J(path.join(d, 'ev-0-half.json')), f = J(path.join(d, 'ev-0-full.json')), spec = J(path.join(d, 'spec-0.json'));
  assert.equal(h.deals, 32000); assert.equal(f.deals, 64000); assert.equal(f.training.trainingDeals, 64000); assert.equal(f.hands.length, spec.hands[0].length);
  assert.ok(f.hands.every(x => Number.isFinite(x.mixed)));
  const again = []; await pf.run(dir, mwcli, { deals: 64000, jobs: 1, threads: 1, samples: 20, log: (s) => again.push(s) });
  assert.match(again[0], /1 already finished/); assert.equal(again.length, 1);
  // amendment 1: with per-deal action streams the training uses the solve's threads and gives the same state for any number
  const st = (t) => { const o = path.join(dir, 'state-t' + t), r = cp.spawnSync(mwcli, [path.join(d, 'spec-0.json'), '2000', String(t), o, '512'], { encoding: 'utf8', env: { ...process.env, EIGHTMAX_THREAD_CHOICE: 'fixed' } });
    assert.equal(r.status, 0, r.stderr); const info = JSON.parse(r.stdout); assert.equal(info.threads, t); return fs.readFileSync(o); };
  assert.ok(st(1).equals(st(3)), 'the state trained on 1 thread and on 3 threads');
});

test('5.29: the validation launcher and script cover 5.11 to 5.29; the 5.28 ones are kept as they ran', () => {
  const ps = fs.readFileSync(path.join(src, 'tools/validate_windows529.ps1'), 'utf8');
  assert.match(ps, /\$Release = '5\.29'/); assert.ok(ps.includes("tool = 'validate_windows529.ps1'")); assert.ok([...ps].every(c => c.charCodeAt(0) < 128), 'ASCII');
  assert.ok(ps.includes("Run-Section '5.29' {") && ps.includes("Run-Section '5.28' {") && ps.includes("validation\\5.29\\windows\\three\\spec.json"));
  for (const n of ['mwcli.exe trains a three-way flop of the 5.29 kit', 'the page carries the chart model pf-5.29-3w-v1', 'the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes', 'the PC kit of items 7 to 9', 'the release folder carries plan-5.29.json, CONVERGENCE-5.29.md and WINDOWS-CI-5.28.md']) assert.ok(ps.includes("Plan '5.29' '" + n), n);
  const v = ROOT_BAT('Run 5.11 to 5.29 validation.bat');
  assert.ok(v.includes('validate_windows529.ps1') && v.includes('if defined EM_TL_INSIDE goto :em_tl_inside') && !v.replace(/\r\n/g, '').includes('\n'));
  assert.ok(fs.existsSync(path.join(root, 'Run 5.11 to 5.28 validation.bat')) && fs.existsSync(path.join(src, 'tools/validate_windows528.ps1')));
  const fx = J(path.join(root, 'validation/5.29/windows/three/spec.json')); assert.equal(fx.batchDeals, 32); assert.equal(fx.abstraction, 'ranked');
});

test('5.29: the validation script and launcher are those launchers/make_script529.py writes from the 5.28 ones; the script passes the static checks of 5.20', () => {
  const d = tmp(); fs.mkdirSync(path.join(d, 'source/tools'), { recursive: true });
  fs.copyFileSync(path.join(src, 'tools/validate_windows528.ps1'), path.join(d, 'source/tools/validate_windows528.ps1'));
  fs.copyFileSync(path.join(root, 'Run 5.11 to 5.28 validation.bat'), path.join(d, 'Run 5.11 to 5.28 validation.bat'));
  const r = cp.spawnSync('python3', [path.join(root, 'launchers/make_script529.py'), d], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr);
  assert.ok(fs.readFileSync(path.join(d, 'source/tools/validate_windows529.ps1')).equals(fs.readFileSync(path.join(src, 'tools/validate_windows529.ps1'))), 'validate_windows529.ps1');
  assert.ok(fs.readFileSync(path.join(d, 'Run 5.11 to 5.29 validation.bat')).equals(fs.readFileSync(path.join(root, 'Run 5.11 to 5.29 validation.bat'))), 'the launcher');
  for (const tool of ['ps_balance.py', 'ps_lint571.py']) { const q = cp.spawnSync('python3', ['-I', path.join(src, 'tools', tool), path.join(src, 'tools/validate_windows529.ps1')], { encoding: 'utf8' }); assert.equal(q.status, 0, tool + ': ' + q.stdout + q.stderr); }
});
