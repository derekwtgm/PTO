// EightMax 5.19 (Phase 9, preflop with values from postflop solves; pf-5.19-v1).
//
//   The comparisons of the release (the size of the corrections, flop sampling, held-out flops, the rounds, how the
//   ranges change) are validation/5.19; these tests cover what the release adds:
//     - without the option the chart model is the model of 5.18: packed strategies and exploitability recorded with the
//       5.18 source, and every packaged chart of 5.18;
//     - the option: what it refuses; with maxIn 3 and cold false and no solved value it is the 5.18 tree and its numbers;
//     - the rules: four players in a pot, cold calls and cold 4-bets against a 3-bet, nothing cold against a 4-bet;
//     - solved values: at the reference ranges a hand's value is the pot times (estimate + correction); zero corrections
//       change nothing; setSolved, dump and restore;
//     - the flop solver's new evalRoot: the two players' values against each other's range add up to zero, and the
//       policy value agrees with what the solver reports;
//     - tools/pf519.js: the flop sets are disjoint, one flop job, the pot shares of a pot add up to one pot;
//     - the packaged 5.19 library: every chart loads into its tree and has the recorded exploitability;
//     - the Windows validation script of 5.19, its launchers and the workflow.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process');
const src = path.resolve(__dirname, '..'), root = path.resolve(src, '..');
const pf = require('../tools/pf519.js'), E = globalThis.EM;
require('../web/lib_deeplib519.js');
const MODEL = 'pf-5.19-v1', NC = 169, base = (S, extra = {}) => ({ ...E.DEEP_LIB.base, stack: S, ...extra });
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em519-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const unrle = (s) => { const A = E.DEEP_LIB.alph; let o = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '.') { o += s[i + 1].repeat(A.indexOf(s[i + 2]) + 4); i += 2; } else o += s[i]; } return o; };

test('5.19 without the option the chart model is the model of 5.18: recorded packed strategies and exploitability, every packaged chart', { timeout: 1800000 }, () => {
  const want = JSON.parse(fs.readFileSync(path.join(root, 'validation/5.19/chart-model-of-5.18.json'), 'utf8'));
  const got = JSON.parse(cp.execFileSync(process.execPath, [path.join(src, 'tools/pf519_identity.js'), '--child', path.join(src, 'web'), '60'], { maxBuffer: 1 << 26 }));
  assert.equal(Object.keys(want).length, 21);
  for (const k of Object.keys(want)) assert.deepEqual(got[k], want[k], k);
});

test('5.19 the option: what is refused; with the 5.18 rules and no solved value it is the 5.18 tree and its numbers', { timeout: 600000 }, () => {
  // 5.20: the message names the cash model too (5.19: '(this program knows pf-5.19-v1)')
  assert.throws(() => E.DeepTree(base(40, { model: 'pf-5.20-v1' })), /Unknown preflop model "pf-5.20-v1" \(this program knows pf-5.19-v1, pf-5.29-3w-v1, cash-5.20-v1 and cash-5.28-pt-v1\)/);   // 5.28: and the per-type cash model; 5.29: and the three-way model
  for (const o of [{ maxIn: 4 }, { cold: true }, { solved: {} }]) assert.throws(() => E.DeepTree(base(40, o)), /need model "pf-5.19-v1"/);
  assert.throws(() => E.DeepTree(base(40, { model: MODEL, maxIn: 5 })), /maxIn is 3 or 4/);
  assert.throws(() => E.DeepTree({ n: 4, stacks: [30, 18, 45, 22], ...E.MTT_ANTE, model: MODEL, icm: { payouts: [50, 30, 20], others: [] } }), /Four-way pots are available with chip values only/);
  assert.doesNotThrow(() => E.DeepTree({ n: 4, stacks: [30, 18, 45, 22], ...E.MTT_ANTE, model: MODEL, maxIn: 3, icm: { payouts: [50, 30, 20], others: [] } }));
  assert.throws(() => E.DeepTree(base(40, { model: MODEL, solved: { '0:Raise 9|1:Call 9': { 0: new Array(NC).fill(0), 1: new Array(NC).fill(0) } } })), /name a pot this tree does not have/);
  const a = E.DeepTree(base(40)), b = E.DeepTree(base(40, { model: MODEL, maxIn: 3, cold: false }));
  assert.equal(a.model, null); assert.equal(b.model, MODEL); assert.equal(b.maxIn, 3); assert.equal(b.cold, false);
  assert.equal(a.nodes.length, b.nodes.length);
  a.iterate(40); b.iterate(40);
  assert.equal(a.pack(), b.pack()); assert.equal(a.exploitability(), b.exploitability());
  assert.throws(() => a.setSolved({}), /setSolved needs model/);
});

test('5.19 the rules: four players in a pot; cold calls and cold 4-bets against a 3-bet; nothing cold against a 4-bet', { timeout: 600000 }, () => {
  const old = E.DeepTree(base(100)), m = E.DeepTree(base(100, { model: MODEL })), three = E.DeepTree(base(100, { model: MODEL, maxIn: 3 })), warm = E.DeepTree(base(100, { model: MODEL, cold: false }));
  const players = (t) => { const c = [0, 0, 0, 0, 0]; for (const d of t.nodes) if (d.type === 2) c[d.players.length]++; return c; };
  assert.equal(players(old)[4], 0); assert.ok(players(m)[4] > 0); assert.equal(players(three)[4], 0); assert.ok(players(warm)[4] > 0);
  assert.ok(m.nodes.length > three.nodes.length && three.nodes.length > old.nodes.length && warm.nodes.length > old.nodes.length);
  // a decision of a seat that has not entered, facing a 3-bet (level 2): none in 5.18 or with cold false; call, 4-bet or fold with the option
  const coldAt = (t, lvl) => t.nodes.filter(d => d.type === 0 && d.lvl === lvl && !d.vol.includes(d.x));
  assert.equal(coldAt(old, 2).length, 0); assert.equal(coldAt(warm, 2).length, 0);
  const c2 = coldAt(m, 2); assert.ok(c2.length > 0);
  assert.ok(c2.some(d => d.acts.some(a => a.kind === 1)) && c2.some(d => d.acts.some(a => a.kind >= 2)) && c2.every(d => d.acts[0].kind === 0));
  for (const t of [old, m, three, warm]) assert.equal(coldAt(t, 3).length, 0);
  // every line of the 5.18 tree is a line of the new one
  const lines = (t) => new Set(t.nodes.filter(d => d.type === 2).map(d => pf.voluntary(d.line)));
  const L = lines(m); for (const k of lines(old)) assert.ok(L.has(k), k);
  // four-way values: finite, and every player's value lies between losing everything it can lose and winning the whole pot
  m.iterate(3); m.evaluate();
  const v = m.view(0); assert.equal(v.type, 'dec'); for (const e of v.ev) for (const x of e) assert.ok(Number.isFinite(x));
  assert.ok(Number.isFinite(m.exploitability()));
});

test('5.19 solved values: zero corrections change nothing; at the reference ranges a value is the pot times (estimate + correction); setSolved, dump and restore', { timeout: 600000 }, () => {
  const cfg = base(40, { model: MODEL, maxIn: 3, cold: false }), m0 = E.DeepTree(cfg);
  m0.iterate(30);
  const pots = []; pf.visit(m0, (nd, reach, mass) => { if (nd.type === 2 && !nd.allIn && nd.players.length === 2 && nd.line.filter(e => e.kind >= 2).length === 1) pots.push({ key: nd.key, mass, text: nd.key }); });
  pots.sort((a, b) => b.mass - a.mass); const pot = pots[0], refs = pf.references(m0, [pot]), ref = refs[pot.key];
  assert.equal(ref.raiser, 'ip'); assert.ok(ref.pot > 0 && ref.stack > 0);
  const zero = { [pot.key]: { [ref.oop]: new Array(NC).fill(0), [ref.ip]: new Array(NC).fill(0) } };
  const z = E.DeepTree({ ...cfg, solved: zero }); z.iterate(30);
  assert.equal(z.solvedPots, 1); assert.equal(z.pack(), m0.pack());
  // a correction of +0.1 pot for the in-position player's aces only: its value at the pot rises by 0.1 pot against the same ranges
  const c = { [pot.key]: { [ref.oop]: new Array(NC).fill(0), [ref.ip]: new Array(NC).fill(0) } }; c[pot.key][ref.ip][0] = 0.1;
  const a = E.DeepTree(cfg), b = E.DeepTree({ ...cfg, solved: c }); a.load(m0.pack()); b.load(m0.pack());
  const node = (t) => t.nodes.find(d => d.type === 2 && d.key === pot.key);
  assert.equal(b.view(node(b).id).solved, true); assert.equal(a.view(node(a).id).solved, false);
  // the decision of the in-position player that leads to the pot is its open; the value of the open moves for aces only
  a.evaluate(); b.evaluate();
  const first = (t) => t.nodes[t.firstIn(ref.ip)], da = first(a), db = first(b), ai = da.acts.findIndex(x => x.kind === 2);
  let moved = 0; for (let h = 0; h < NC; h++) { const d = (db.VA[ai][h] - da.VA[ai][h]) / Math.max(1e-300, da.norm[h]); if (h === 0) assert.ok(d > 0, 'aces gain'); else if (Math.abs(d) > 1e-12) moved++; }
  assert.equal(moved, 0);
  // exactly: summed over what follows the open, the gain is pot * 0.1 * P(the pot is reached | aces opened), at most pot * 0.1
  const gain = (db.VA[ai][0] - da.VA[ai][0]) / da.norm[0]; assert.ok(gain > 0 && gain <= ref.pot * 0.1 + 1e-9, String(gain));
  // setSolved gives the tree built with the values; dump and restore continue to the same strategies
  const s1 = E.DeepTree(cfg); s1.iterate(10); s1.setSolved(c); s1.iterate(10);
  const s2 = E.DeepTree(cfg); s2.iterate(10); const st = s2.dump(), s3 = E.DeepTree({ ...cfg, solved: c }); s3.restore(st); s3.iterate(10);
  assert.equal(s3.iterations, 20); assert.equal(s1.pack(), s3.pack()); assert.equal(s1.exploitability(), s3.exploitability());
  assert.throws(() => E.DeepTree(base(25, { model: MODEL })).restore(st), /belongs to another preflop tree/);
  assert.throws(() => s1.setSolved({ nope: {} }), /name a pot this tree does not have/);
  // the estimate the corrections are measured against: shares of the two players at the reference ranges add up to the pot
  const est = a.estShare(node(a).id, [null, null, null, null, null, null, null, null].map((_, p) => (ref.seats[p] ? Float64Array.from(ref.seats[p].reach) : null)));
  const pi = E.initPushFoldTables().pi; let tot = 0, den = 0;
  for (const [p, q] of [[ref.oop, ref.ip], [ref.ip, ref.oop]]) { let s = 0, d = 0; for (let h = 0; h < NC; h++) if (Number.isFinite(est[p][h])) { const w = pi[h] * ref.seats[p].reach[h]; s += w * est[p][h]; d += w; } tot += s / d; den++; }
  assert.ok(Math.abs(tot - 1) < 0.02, 'estimated shares of the two ranges: ' + tot);
});

test('5.19 the flop solver: evalRoot against the ranges gives the policy value, and the two players add up to zero; one flop job of the tool', { timeout: 1800000 }, t => {
  const m = E.DeepTree(base(25, { model: MODEL, maxIn: 3, cold: false })); m.iterate(60);
  const pots = []; pf.visit(m, (nd, reach, mass) => { if (nd.type === 2 && !nd.allIn && nd.players.length === 2 && nd.line.filter(e => e.kind >= 2).length === 2) pots.push({ key: nd.key, mass, text: nd.key }); });
  pots.sort((a, b) => b.mass - a.mass); const pot = pots[0], ref = pf.references(m, [pot])[pot.key];
  for (const p of [ref.oop, ref.ip]) assert.ok(ref.seats[p].classes > 0 && ref.seats[p].classes <= NC);
  const dir = tmp(t), sets = pf.flopSets(8);
  assert.equal(sets.main.length, 8); assert.ok(sets.held.length >= 4);
  const key = f => f.cards.join(','), mainKeys = new Set(sets.main.map(key)); for (const f of sets.held) assert.ok(!mainKeys.has(key(f)));
  const results = [];
  for (const f of sets.main.slice(0, 2)) {
    const jf = path.join(dir, 'j.json'), of = path.join(dir, 'o.json'); fs.writeFileSync(jf, JSON.stringify({ id: 'x', ref, cards: f.cards, w: f.w }));
    cp.execFileSync(process.execPath, [path.join(src, 'tools/pf519.js'), 'flop', jf, of]); const r = JSON.parse(fs.readFileSync(of, 'utf8')); results.push(r);
    assert.ok(r.exploitabilityPctPot <= pf.FLOP_TOL || r.iterations >= pf.FLOP_MAXIT); assert.ok(r.iterations <= pf.FLOP_MAXIT);
    // chips won by the two ranges against each other: zero in total (num is summed over the hands of a class with the opponent's reach)
    let s = 0, mass = 0; for (const [p, q] of [[ref.oop, ref.ip], [ref.ip, ref.oop]]) for (let h = 0; h < NC; h++) { s += ref.seats[p].reach[h] * r.num[p][h]; mass += ref.seats[p].reach[h] * r.den[p][h]; }
    assert.ok(Math.abs(s) / (mass / 2) < 1e-4 * ref.pot, 'zero sum: ' + s / (mass / 2));
  }
  const u = pf.shares(ref, results); let tot = 0;
  for (const p of [ref.oop, ref.ip]) { let s = 0, d = 0; for (let h = 0; h < NC; h++) if (u[p][h] != null) { const w = results.reduce((a, r) => a + r.w * r.den[p][h], 0) * ref.seats[p].reach[h]; s += w * u[p][h]; d += w; } tot += s / d; }
  assert.ok(Math.abs(tot - 1) < 1e-4, 'the two ranges share one pot: ' + tot);
});

test('5.19 the packaged library: every chart loads into its tree and has the recorded exploitability; what the charts say about themselves', { timeout: 3600000 }, () => {
  const L = E.DEEP_LIB519; assert.equal(L.model, MODEL); assert.equal(L.base.model, MODEL); assert.equal(L.base.n, 8); assert.ok(L.depths.length >= 1);
  for (const S of L.depths) {
    const c = L.charts[S].solved, cr = L.charts[S].rules; assert.ok(E.DEEP_LIB.depths.includes(S));
    const r = E.DeepTree({ ...L.base, stack: S }); r.load(unrle(cr.data)); assert.equal(r.solvedPots, 0); assert.equal(+r.exploitability().toFixed(5), cr.meta.ex, S + ' bb, rules');
    const m = E.DeepTree({ ...L.base, stack: S, solved: c.solved }); m.load(unrle(c.data));
    assert.equal(m.solvedPots, c.meta.pots.length); assert.equal(Object.keys(c.solved).length, c.meta.pots.length);
    assert.equal(+m.exploitability().toFixed(5), c.meta.ex, S + ' bb');
    assert.ok(c.meta.solvedShareOfFlops > 0 && c.meta.solvedShareOfFlops < 1); assert.ok(c.meta.flops >= 4);
    // rule D of the plan: shown first only if the held-out rule holds and the rounds converged
    assert.equal(c.meta.first, c.meta.converged === true && c.meta.heldOut.holds === true, S + ' bb: shown first');
    assert.equal(c.meta.heldOut.holds, c.meta.heldOut.better >= 0.8 * c.meta.heldOut.of); assert.equal(c.meta.converged, c.meta.largestMove < 1.0);
    for (const k of Object.keys(c.solved)) for (const p of Object.keys(c.solved[k])) { assert.equal(c.solved[k][p].length, NC); for (const x of c.solved[k][p]) assert.ok(Number.isFinite(x) && Math.abs(x) < 3 && Math.abs(Math.round(x * 1e4) / 1e4 - x) < 1e-12); }
    assert.throws(() => E.DeepTree({ ...L.base, stack: S, solved: c.solved, maxIn: 3, cold: false }).load(unrle(c.data)), /does not match this tree|Bad preflop library data/);
  }
  const app = fs.readFileSync(path.join(src, 'web/app.js'), 'utf8');
  for (const s of ['EM.DEEP_LIB519', 'data-dp-src="519r"', 'data-dp-src="519s"', 'data-dp-src="518"', 'dp-519-note', 'Experimental: on held-out flops the estimate was nearer', 'Not validated against a full solve of the eight-player game']) assert.ok(app.includes(s), s);
  assert.ok(fs.readFileSync(path.join(src, 'tools/build.js'), 'utf8').includes("'lib_deeplib519'"));
});

test('5.19 Windows validation: the script keeps every section of the 5.18 script and adds the preflop section; launchers; workflow', () => {
  const version = fs.readFileSync(path.join(src, 'VERSION'), 'utf8').trim(); assert.ok(['5.19', '5.20', '5.21', '5.22', '5.23', '5.24', '5.25', '5.26', '5.27', '5.28', '5.29', '5.30', '5.31', '5.32', '5.33', '5.34', '5.35', '5.36', '5.37', '5.38'].includes(version), version);
  const ps = fs.readFileSync(path.join(src, 'tools/validate_windows519.ps1'), 'utf8'), ps518 = fs.readFileSync(path.join(src, 'tools/validate_windows518.ps1'), 'utf8');
  assert.match(ps, /\$Release = '5\.19'/); assert.match(ps518, /\$Release = '5\.18'/);
  const sections = (s) => [...s.matchAll(/Section '([^']+)'/g)].map(x => x[1]);
  const a = new Set(sections(ps)); for (const s of sections(ps518)) assert.ok(a.has(s), s);
  assert.ok(a.has('preflop 5.19'));
  for (const s of ['EM.DEEP_LIB519', 'pf-5.19-v1', 'lib_deeplib519.js', 'Windows-focused-validation-', 'Windows-validation-']) assert.ok(ps.includes(s), s);
  for (const f of ['Run 5.19 Windows validation.bat', 'Run 5.19 focused validation.bat']) { const b = fs.readFileSync(path.join(root, f), 'utf8'); assert.ok(b.includes('validate_windows519.ps1'), f); assert.ok(!b.includes('validate_windows518.ps1'), f); }
  const wf = path.join(root, '.github/workflows/windows.yml');
  if (fs.existsSync(wf)) { const y = fs.readFileSync(wf, 'utf8'); for (const s of [version === '5.19' ? 'validate_windows519.ps1' : 'validate_windows535.ps1', version === '5.19' ? 'Windows-validation-5.19.json' : 'Windows-validation-5.35.json', 'source/tests/v519.test.js']) assert.ok(y.includes(s), s); }   // 5.20: the workflow runs validate_windows520.ps1   // 5.24: validate_windows524.ps1   // 5.25: validate_windows525.ps1   // 5.26: validate_windows526.ps1
});
