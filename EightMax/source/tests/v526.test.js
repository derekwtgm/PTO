'use strict';
// EightMax 5.26: preflop charts from flop solves (release-5.26/plan-5.26.json, written before any measurement).
//   fit-5.26-v1   tools/pf526.js fits 12 numbers per heads-up pot to its flop solves; at the 5.18 parameters the family
//                 is the 5.18 estimate (rule P0) at every heads-up pot of a chart, not only the benchmark pot
//   estShare3     web/lib_deep.js (read-only): the estimate's three-way main-pot share, equal to what showVals uses
//   unchanged     training, checkpoints, the 5.18, 5.19 and 5.20 chart libraries keep their bytes
//   the flops     the 164 flops of the plan are drawn again bit for bit (tools/kit526/flops-check.json)
//   the PC kit    "Run 5.26 preflop fit on this PC.bat", kit526/run.ps1 (Node.js pinned by SHA-256), pc526.js
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const src = path.join(__dirname, '..'), root = path.join(src, '..');
const P = require('../tools/pf526.js'), P19 = require('../tools/pf519.js'), EM = globalThis.EM;
const TB = EM.initPushFoldTables(), NC = 169, MT = TB.MT, pi = TB.pi;
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const chart = (it = 300) => { const m = EM.DeepTree(P.cfgOf(6, 25)); m.iterate(it); m.evaluate(); return m; };

test('5.26: the chart libraries of 5.18, 5.19 and 5.20 keep their bytes', () => {
  const want = { 'lib_deeplib.js': '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383', 'lib_deeplib6.js': '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65',
    'lib_deeplib519.js': '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582', 'lib_deeplib520.js': '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce' };
  for (const [f, h] of Object.entries(want)) assert.equal(sha(path.join(src, 'web', f)), h, f);
});

test('5.26 rule P0: the family at the 5.18 parameters is lib_deep estShare at every heads-up pot of a chart', () => {
  const m = chart(); let pots = 0, worst = 0;
  P19.visit(m, (nd, reach) => {
    if (nd.type !== 2 || nd.allIn || nd.players.length !== 2) return;
    const [oop, ip] = nd.players.slice().sort((a, b) => EM.postflopOrder(a, m.n) - EM.postflopOrder(b, m.n));
    if (nd.behind[oop] < 1e-9 || nd.behind[ip] < 1e-9) return;
    const est = m.estShare(nd.id, reach), ref = { oop, ip, raiser: nd.agg === ip ? 'ip' : nd.agg === oop ? 'oop' : 'limp', seats: { [oop]: { reach: reach[oop] }, [ip]: { reach: reach[ip] } } };
    const S = P.potShape(ref, nd.kb), th = P.theta518(nd.kb, S.agIP);
    for (const s of S.seats) { const f = P.familyShares(th, s.sign, s.ro); for (let h = 0; h < NC; h++) { if (!Number.isFinite(est[s.p][h])) { assert.ok(!Number.isFinite(f[h])); continue; } worst = Math.max(worst, Math.abs(f[h] - est[s.p][h])); } }
    pots++;
  });
  assert.ok(pots >= 20, 'heads-up pots: ' + pots);
  assert.ok(worst <= 1e-9, 'largest difference ' + worst);
});

test('5.26 estShare3: the three-way share is what showVals uses, and it is refused elsewhere', () => {
  const m = chart(); let nodes = 0, worst = 0, two = null;
  const mv = (x) => { const o = new Float64Array(NC); for (let y = 0; y < NC; y++) { const v = x[y]; if (!(v > 0)) continue; for (let h = 0; h < NC; h++) o[h] += MT[y * NC + h] * v; } return o; };
  m.evaluate();
  P19.visit(m, (nd, reach) => {
    if (nd.type !== 2 || nd.allIn) return;
    if (nd.players.length === 2) { two = two || nd; return; }
    if (nd.players.length !== 3 || !nd.B) return;
    const s3 = m.estShare3(nd.id, reach), Rv = reach.map(mv);
    for (const a of nd.players) {
      const o = nd.players.filter(y => y !== a); let main = 0, other = 0;
      for (const l of nd.pots) if (l.eligible.includes(a)) { if (l.eligible.length === 3) main += l.amount; else other += l.amount; }
      if (other) continue;
      const base = m.stacks[a] - m.dead[a] - nd.cb[a];
      for (let h = 0; h < NC; h++) {
        let env = 1; for (let p = 0; p < m.n; p++) if (!nd.players.includes(p)) env *= Rv[p][h];
        const den = env * Rv[o[0]][h] * Rv[o[1]][h]; if (den < 1e-6) continue;
        worst = Math.max(worst, Math.abs((nd.B.V[a][h] / den - base) / main - s3[a][h]));
      }
    }
    nodes++;
  });
  assert.ok(nodes >= 10, 'three-way pots: ' + nodes);
  assert.ok(worst < 1e-9, 'largest difference ' + worst);
  assert.throws(() => m.estShare3(two.id, Array.from({ length: m.n }, () => null)), /three-way pots/);
});

test('5.26 fit-5.26-v1: the fit recovers the parameters of exact family data, and the 5.18 parameters give a zero table', () => {
  const m = chart(); let ref = null;
  P19.visit(m, (nd, reach) => { if (!ref && nd.type === 2 && !nd.allIn && nd.key === '3:Raise 2|5:Call 1') ref = P19.references(m, [{ key: nd.key, text: '' }])[nd.key]; });
  ref.kb = m.nodes.find(x => x.type === 2 && x.key === '3:Raise 2|5:Call 1').kb;
  const S = P.potShape(ref, ref.kb), th0 = P.theta518(ref.kb, S.agIP), truth = th0.map((v, i) => v + (i === 0 ? 0.08 : i === 1 ? -0.03 : i === 2 ? 0.02 : 0.01 * ((i % 3) - 1)));
  const u = {}; for (const s of S.seats) { const f = P.familyShares(truth, s.sign, s.ro); u[s.p] = Array.from(f, (v, h) => (ref.seats[s.p].cand[h] ? v : null)); }
  const f = P.lmFit(ref, u);
  for (let i = 0; i < 12; i++) assert.ok(Math.abs(f.theta[i] - truth[i]) < 2e-4, 'parameter ' + i + ': ' + f.theta[i] + ' vs ' + truth[i]);
  assert.ok(f.cost < 1e-12 && f.cost < f.costStart);
  const zero = { [ref.oop]: P.familyShares(th0, -1, ref.seats[ref.ip].reach), [ref.ip]: P.familyShares(th0, 1, ref.seats[ref.oop].reach) };
  for (const p of [ref.oop, ref.ip]) for (let h = 0; h < NC; h++) if (ref.seats[p].est[h] != null) assert.ok(Math.abs(zero[p][h] - ref.seats[p].est[h]) < 1e-9);
});

test('5.26: the 164 flops of the plan are drawn again bit for bit (sets A 50, B 50, H 64, all different)', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em526-')), f = path.join(d, 'flops.json');
  try {
    const log = console.log; console.log = () => {}; try { P.draw(f); } finally { console.log = log; }
    const fl = JSON.parse(fs.readFileSync(f, 'utf8')).flops, want = JSON.parse(fs.readFileSync(path.join(src, 'tools/kit526/flops-check.json'), 'utf8')).flops;
    assert.deepEqual(fl.map(x => x.text), want);
    assert.equal(new Set(want).size, 164);
    assert.deepEqual(['A', 'B', 'H'].map(s => fl.filter(x => x.set === s).length), [50, 50, 64]);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('5.26: the PC kit pins Node.js by SHA-256, runs item 10 first, and keeps at most 6 solves at a time', () => {
  const ps = fs.readFileSync(path.join(src, 'tools/kit526/run.ps1'), 'utf8'), pc = fs.readFileSync(path.join(src, 'tools/pc526.js'), 'utf8'), pf = fs.readFileSync(path.join(src, 'tools/pf526.js'), 'utf8');
  assert.ok(ps.includes("$NodeSha = '4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3'") && ps.includes("$NodeVer = 'v22.23.5'") && ps.includes('Get-FileHash -Algorithm SHA256'));
  assert.ok(pc.indexOf("step('three-run'") < pc.indexOf('extendChart(c.n'), 'item 10 before item 9');
  assert.ok(pf.includes('Math.min(6, +process.env.PF526_JOBS || 3)') && pf.includes('Math.min(6, jobs || 3, meta.flops.length)'));
  for (const s of [ps, pc]) assert.ok([...s].every(c => c.charCodeAt(0) < 128));
});
