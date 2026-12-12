// EightMax 5.20 (Phase 10, cash games): the preflop chart model cash-5.20-v1 (design section 5) and the Preflop tab.
//
//   Tested here:
//     - without a model and with pf-5.19-v1 the chart model is the model of 5.19 (tools/chart520_identity.js: the
//       5.19 web directory and this one, each in its own process; the 21 recorded cases of the 5.18 model);
//     - the option: refusals and messages, the 5.18 rules by default, maxIn 4 and cold accepted, no ante, cash sizes;
//     - the 5-bet level; the straddle tree; the rake (heads-up values add up to P - R, rake by the [0, 1] share,
//       multiway layers scaled, folds unraked, all-in rake, the two clamps and the growth factor); the growth table;
//     - the provisional library web/lib_deeplib520.js loads to its recorded exploitability; gen_deep520.js;
//     - tools/pf520.js (a small raked flop study, the fingerprints of the saved flops, the growth rule on recorded numbers
//       by seats and depth);
//     - the interface: tools/pf_ui519.js and tools/pf_ui520.js in Chromium (when Playwright is there).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process');
const src = path.resolve(__dirname, '..'), root = path.resolve(src, '..');
process.env.EXTRA_LIBS = 'lib_wasm.js,lib_postflop.js,lib_flops.js,lib_deep.js,lib_deeplib.js,lib_deeplib6.js';
const E = require('../tools/loadlib.js');
require('../web/lib_deeplib519.js');
const LIB520 = path.join(src, 'web/lib_deeplib520.js');
if (fs.existsSync(LIB520)) require(LIB520);
const NC = 169, CASH = 'cash-5.20-v1', K = E.DEEP_KIND, TB = E.initPushFoldTables(), pi = TB.pi, MT = TB.MT;
const cash = (extra = {}) => ({ n: 6, stack: 100, model: CASH, ...extra });
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em520c-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const OLD519 = process.env.EM_OLD519_WEB || '/home/user/old519/source/web';
const decs = (m) => m.nodes.filter(d => d.type === 0);
const shows = (m) => m.nodes.filter(d => d.type === 2);
const leftOf = (nd) => nd.players.map(p => nd.behind[p]).sort((a, b) => b - a)[1];

test('5.20 without a model and with pf-5.19-v1 the chart model is the model of 5.19 (tools/chart520_identity.js)', { timeout: 3600000 }, (t) => {
  if (!fs.existsSync(path.join(OLD519, 'lib_deep.js'))) { t.skip('the 5.19 web directory is not here (' + OLD519 + '; set EM_OLD519_WEB)'); return; }
  const r = cp.spawnSync(process.execPath, [path.join(src, 'tools/chart520_identity.js'), OLD519], { encoding: 'utf8', timeout: 3600000, maxBuffer: 1 << 26 });
  assert.equal(r.status, 0, r.stdout.slice(-3000) + r.stderr.slice(-2000));
  assert.match(r.stdout, /comparisons identical/);
  assert.ok(!/DIFFERENT/.test(r.stdout));
  for (const s of ['packaged chart, 8 seats, 100 bb', 'recorded: packaged chart, 6 seats, 15 bb', 'maxIn 4, cold on, solved values for two pots', 'maxIn 3, cold off, no solved values', 'lib_deeplib519 chart, 100 bb, solved']) assert.ok(r.stdout.includes(s), s);
});

test('5.20 the option: refusals and messages; 5.18 rules by default, maxIn 4 and cold accepted; no ante by default; cash sizes', () => {
  // the unknown-model message names both models; the model-less message of maxIn, cold and solved is the one of 5.19
  assert.throws(() => E.DeepTree(cash({ model: 'cash-5.21-v1' })), /^Error: Unknown preflop model "cash-5.21-v1" \(this program knows pf-5.19-v1, pf-5.29-3w-v1, cash-5.20-v1 and cash-5.28-pt-v1\)$/);   // 5.28: and the per-type cash model; 5.29: and the three-way model
  for (const o of [{ maxIn: 4 }, { cold: true }, { solved: {} }]) assert.throws(() => E.DeepTree({ n: 6, stack: 100, ...o }), /^Error: maxIn, cold and solved need model "pf-5.19-v1"$/);
  for (const o of [{ rake: { rate: 0.05 } }, { straddle: true }, { fiveBet: 2.2 }]) {
    assert.throws(() => E.DeepTree({ n: 6, stack: 100, ...o }), /^Error: rake, straddle and fiveBet need model "cash-5.20-v1"$/);
    assert.throws(() => E.DeepTree({ n: 6, stack: 100, model: 'pf-5.19-v1', ...o }), /need model "cash-5.20-v1"/);
  }
  assert.throws(() => E.DeepTree(cash({ solved: {} })), /^Error: Solved values are not available with model "cash-5.20-v1"$/);
  assert.throws(() => E.DeepTree(cash({ icm: { payouts: [50, 30, 20] } })), /^Error: ICM is not available with model "cash-5.20-v1"/);
  assert.throws(() => E.DeepTree(cash({ maxIn: 5 })), /maxIn is 3 or 4/);
  assert.throws(() => E.DeepTree(cash({ n: 2, straddle: true })), /^Error: A straddle needs three or more players$/);
  assert.throws(() => E.DeepTree(cash({ straddle: 'yes' })), /straddle is true or false/);
  for (const o of [{ open: 2 }, { open: 1.5 }, { sbOpen: 2 }]) assert.throws(() => E.DeepTree(cash({ straddle: true, ...o })), /^Error: With a straddle the opening size must be above 2 bb$/);
  assert.doesNotThrow(() => E.DeepTree(cash({ open: 2 })));   // without a straddle an open of 2 is a min-raise
  for (const r of [{ rate: 0 }, { rate: 0.26 }, { rate: -0.1 }, { rate: 'x' }, {}]) assert.throws(() => E.DeepTree(cash({ rake: r })), /^Error: The rake rate must be above 0 and at most 0.25$/);
  for (const c of [0, -1, Infinity]) assert.throws(() => E.DeepTree(cash({ rake: { rate: 0.05, cap: c } })), /^Error: The rake cap must be above 0 bb$/);
  for (const g of [0.9, 0, NaN, '1.5', [1], { 100: 0.5 }, { 100: '1.2' }, { x: 1.2 }, {}]) assert.throws(() => E.DeepTree(cash({ rake: { rate: 0.05, growth: g } })), /^Error: The rake growth is a number of at least 1 or a table/, String(g));
  assert.throws(() => E.DeepTree(cash({ stack: 260 })), /between 5 and 250bb/);
  assert.doesNotThrow(() => E.DeepTree(cash({ stack: 250, n: 2 })));
  // rules
  const m = E.DeepTree(cash()), m4 = E.DeepTree(cash({ stack: 40, maxIn: 4, cold: true }));
  assert.equal(m.model, CASH); assert.equal(m.maxIn, 3); assert.equal(m.cold, false); assert.equal(m.straddle, false); assert.equal(m.rake, null); assert.equal(m.growth, null);
  assert.equal(m4.maxIn, 4); assert.equal(m4.cold, true);
  assert.ok(shows(m4).some(d => d.players.length === 4)); assert.ok(!shows(m).some(d => d.players.length === 4));
  assert.ok(decs(m4).some(d => d.lvl === 2 && !d.vol.includes(d.x)), 'cold decisions against a 3-bet with cold true');
  assert.ok(!decs(E.DeepTree(cash({ stack: 40 }))).some(d => d.lvl === 2 && !d.vol.includes(d.x)));
  assert.ok(m4.nodes.length > E.DeepTree(cash({ stack: 40 })).nodes.length, 'the cash tree with maxIn 4 and cold on is larger than with maxIn 3');
  // no ante by default, cfg.anteType still wins; the cash sizes at every depth
  assert.deepEqual(Array.from(m.dead), [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(Array.from(E.DeepTree(cash({ anteType: 'classic', ante: 0.1 })).dead), [0.1, 0.1, 0.1, 0.1, 0.1, 0.1]);
  for (const S of [20, 100, 250]) assert.deepEqual(E.DeepTree(cash({ stack: S })).sizes, { open: 2.5, sbOpen: 3, iso: 4, m3ip: 3, m3oop: 4, m4: 2.3, m5: 2.2 });
  assert.equal(E.DeepTree(cash({ fiveBet: 2.5 })).sizes.m5, 2.5);
  assert.deepEqual(E.deepCashSizes(true), { open: 5, sbOpen: 6, iso: 4, threeBetIP: 3, threeBetOOP: 4, fourBet: 2.3, fiveBet: 2.2 });
  // the model-less tree has no 5-bet size and no cash fields
  const plain = E.DeepTree({ n: 6, stack: 100 }); assert.equal(plain.model, null); assert.equal('m5' in plain.sizes, false); assert.equal('straddle' in plain, false); assert.equal('rake' in plain, false);
});

test('5.20 the 5-bet level: facing a 4-bet the all-in is always offered, and a 5-bet to bet x fiveBet where it is at most 45% of the stack; all-in only above', () => {
  for (const [S, n] of [[100, 6], [150, 6], [250, 8]]) {
    const m = E.DeepTree(cash({ stack: S, n })), old = E.DeepTree({ n, stack: S, anteType: 'none', open: 2.5, sbOpen: 3, iso: 4, threeBetIP: 3, threeBetOOP: 4, fourBet: 2.3 });
    let raised = 0, notRaised = 0;
    for (const d of decs(m).filter(d => d.lvl === 3)) {
      // a player who may re-raise at all (not a flat caller after a squeeze, the raise not closed) always has the all-in
      const left = m.stacks[d.x] - m.dead[d.x], R = d.bet * 2.2, raise = d.acts.find(a => a.kind === K.RAISE);
      if (!d.acts.some(a => a.kind >= K.RAISE)) continue;
      assert.ok(d.acts.some(a => a.kind === K.JAM), 'the all-in is offered at level 3');
      if (raise) { raised++; assert.ok(R <= 0.45 * left + 1e-12); assert.ok(Math.abs(raise.to - R) < 1e-9, raise.to + ' ' + R); assert.match(raise.label, /^5-bet /); }
      else { notRaised++; assert.ok(R > 0.45 * left - 1e-12, 'a 5-bet that fits is offered: ' + R + ' of ' + left); }
    }
    assert.ok(raised > 0 && (S > 100 || notRaised > 0), S + ' bb: ' + raised + ' with a 5-bet, ' + notRaised + ' without');
    for (const d of decs(m).filter(d => d.lvl >= 4)) assert.ok(!d.acts.some(a => a.kind === K.RAISE), 'level 4 and above: all-in only');
    for (const d of decs(old).filter(d => d.lvl >= 3)) assert.ok(!d.acts.some(a => a.kind === K.RAISE), 'the 5.18 model has no 5-bet raise');
    assert.ok(m.nodes.length > old.nodes.length);
  }
});

test('5.20 the straddle tree: seat 1 first, the straddler last, no limps, doubled default opens, absolute custom sizes, the straddler sized as a blind, it closes a three-way pot, the big blind first in', () => {
  for (const n of [3, 6, 8]) {
    const m = E.DeepTree(cash({ n, straddle: true, rake: { rate: 0.05, cap: 3 } })), sb = n - 2, bb = n - 1, root = m.nodes[0];
    assert.equal(m.straddle, true);
    assert.equal(root.type, 0); assert.equal(root.x, 1, 'the first actor is seat 1'); assert.equal(root.bet, 2); assert.equal(root.toCall, 2 - root.cb[1]); assert.equal(root.cb[0], 2); assert.equal(root.cb[bb], 1); assert.equal(root.cb[sb], 0.5);
    // no limps: nobody calls the straddle, the small blind included; the straddler never acts at level 0 (its option)
    for (const d of decs(m).filter(d => d.lvl === 0)) { assert.ok(!d.acts.some(a => a.kind === K.CALL), m.positions[d.x] + ' may call the straddle'); assert.notEqual(d.x, 0); }
    // first-in spots for seats 1..n-1; the big blind is first in when everyone folds to it
    for (let s = 1; s < n; s++) { const d = m.nodes[m.firstIn(s)]; assert.equal(d.type, 0); assert.equal(d.x, s); assert.equal(d.lvl, 0); assert.equal(d.vol.length, 0); }
    // doubled default opens, from the small blind 6
    const op = (s) => m.nodes[m.firstIn(s)].acts.find(a => a.kind === K.RAISE);
    assert.equal(op(1).to, 1 === sb ? 6 : 5); assert.equal(op(bb).to, 5); assert.equal(op(sb).to, 6);
    // everyone folds to the straddler: it wins the pot
    let id = 0; for (let s = 1; s < n; s++) id = m.nodes[id].acts.find(a => a.kind === K.FOLD).child;
    assert.equal(m.nodes[id].type, 1); assert.equal(m.nodes[id].w, 0);
    // the straddler acts last against an open; its 3-bet is the out-of-position size (4x), an in-position player's 3x
    const opened = m.nodes[op(1).child];
    let d = opened; while (d.type === 0 && d.x !== 0) d = m.nodes[d.acts.find(a => a.kind === K.FOLD).child];
    assert.equal(d.x, 0); assert.equal(d.lvl, 1);
    const tb = (nd) => nd.acts.find(a => a.kind === K.RAISE);
    assert.ok(tb(d) && Math.abs(tb(d).to - 4 * op(1).to) < 1e-9, 'straddler 3-bets to 4 x the open: ' + (tb(d) && tb(d).to));
    if (n >= 6) { const ip = m.nodes[op(1).child]; assert.notEqual(ip.x, sb); assert.ok(Math.abs(tb(ip).to - 15) < 1e-9); }
    // three-way close: seat 1 opens, seat 2 calls (n >= 6: seat 2 is not a blind), the rest fold to the straddler: the straddler may call, the big blind may not
    if (n >= 6) {
      const call2 = m.nodes[opened.acts.find(a => a.kind === K.CALL).child];
      assert.equal(call2.x, 3);
      let e = call2; while (e.type === 0 && e.x !== bb) e = m.nodes[e.acts.find(a => a.kind === K.FOLD).child];
      assert.equal(e.x, bb); assert.ok(!e.acts.some(a => a.kind === K.CALL), 'the big blind does not close with a straddle');
      const f = m.nodes[e.acts.find(a => a.kind === K.FOLD).child]; assert.equal(f.x, 0); assert.ok(f.acts.some(a => a.kind === K.CALL), 'the straddler closes the three-way pot');
      const plain = E.DeepTree(cash({ n })), o2 = plain.nodes[plain.nodes[plain.firstIn(0)].acts.find(a => a.kind === K.RAISE).child];
      let g = plain.nodes[o2.acts.find(a => a.kind === K.CALL).child]; while (g.type === 0 && g.x !== bb) g = plain.nodes[g.acts.find(a => a.kind === K.FOLD).child];
      assert.ok(g.acts.some(a => a.kind === K.CALL), 'without a straddle the big blind closes');
    }
  }
  // absolute custom sizes: not doubled; from above 2 to below 4 they become the raise to 4
  const at = (o) => { const m = E.DeepTree(cash({ straddle: true, ...o })); return m.nodes[0].acts.filter(a => a.kind === K.RAISE).map(a => a.to); };
  assert.deepEqual(at({ open: 7 }), [7]); assert.deepEqual(at({ open: 3 }), [4]); assert.deepEqual(at({ open: 2.5 }), [4]);
  const sbo = (o) => { const m = E.DeepTree(cash({ straddle: true, ...o })); return m.nodes[m.firstIn(4)].acts.filter(a => a.kind === K.RAISE).map(a => a.to); };
  assert.deepEqual(sbo({ sbOpen: 3.5 }), [4]); assert.deepEqual(sbo({ sbOpen: 9 }), [9]);
  // without the option the straddle changes nothing: straddle false is the cash tree without the key; and a cash tree
  // without rake and straddle, at a depth without 5-bet raises, is the model-less tree with the cash sizes and no ante
  const a = E.DeepTree(cash()), b = E.DeepTree(cash({ straddle: false }));
  assert.equal(a.nodes.length, b.nodes.length); a.iterate(3); b.iterate(3); assert.equal(a.pack(), b.pack());
  for (const n of [6, 8]) {
    const c = E.DeepTree(cash({ n, stack: 40 })), d = E.DeepTree({ n, stack: 40, anteType: 'none', open: 2.5, sbOpen: 3, iso: 4, threeBetIP: 3, threeBetOOP: 4, fourBet: 2.3 });
    assert.ok(!decs(c).some(x => x.lvl === 3 && x.acts.some(y => y.kind === K.RAISE)), 'no 5-bet raise at 40 bb');
    assert.equal(c.nodes.length, d.nodes.length); c.iterate(3); d.iterate(3); assert.equal(c.pack(), d.pack()); assert.equal(c.exploitability(), d.exploitability());
  }
});

test('5.20 rake: all-in pots min(cap, rate P); other pots min(cap, rate P g, rate (P + players x left)); folds unraked; multiway layers scaled by (P - R) / P', () => {
  const S = 100, cases = [{ rate: 0.05, cap: 3 }, { rate: 0.05, cap: 0.5 }, { rate: 0.1 }, { rate: 0.05, growth: 1000 }, { rate: 0.05, cap: 3, growth: { 100: 1.5, 200: 2 } }];
  for (const rk of cases) {
    const m = E.DeepTree(cash({ stack: S, rake: rk })), g = E.deepGrowthAt(rk.growth, S);
    assert.equal(m.growth, g); assert.deepEqual(m.rake, rk.cap != null ? { rate: rk.rate, cap: rk.cap } : { rate: rk.rate });
    let capBinds = 0, secondBinds = 0, growthBinds = 0;
    for (const nd of m.nodes) {
      if (nd.type === 1) { assert.equal(nd.rake, undefined, 'no flop, no drop'); assert.equal('rake' in m.view(nd.id), false); continue; }
      if (nd.type !== 2) continue;
      const P = nd.pot, k = nd.players.length;
      let want = rk.rate * P;
      if (!nd.allIn) { want = want * g; const most = rk.rate * (P + k * leftOf(nd)); if (most < want) { want = most; secondBinds++; } else growthBinds++; }
      if (rk.cap != null && want > rk.cap) { want = rk.cap; capBinds++; }
      assert.equal(nd.rake, want, nd.key);
      assert.equal(m.view(nd.id).rake, want);
      if (k > 2) {
        const f = (P - nd.rake) / P, gross = nd.grossPots;
        assert.equal(gross.length, nd.pots.length);
        gross.forEach((l, i) => { assert.equal(nd.pots[i].amount, l.amount * f); assert.deepEqual(nd.pots[i].eligible, l.eligible); });
        assert.ok(Math.abs(gross.reduce((a, l) => a + l.amount, 0) - P) < 1e-9 * P);
        assert.ok(Math.abs(nd.pots.reduce((a, l) => a + l.amount, 0) - (P - nd.rake)) < 1e-9 * P);
      } else assert.equal(nd.grossPots, undefined);
    }
    if (rk.cap === 0.5) assert.ok(capBinds > 0);
    if (rk.growth === 1000) assert.ok(secondBinds > 0 && growthBinds === 0, 'the second clamp binds wherever money is left');
    if (rk.cap === 3 && rk.growth == null) assert.ok(capBinds > 0 && growthBinds > 0);
  }
  // an unraked cash tree has no rake anywhere
  for (const nd of E.DeepTree(cash()).nodes) assert.equal(nd.rake, undefined);
});

test('5.20 rake in the heads-up value: the two values add up to P - R; the rake is paid in proportion to the [0, 1] share', () => {
  // two seats: the pots after "SB Raise, BB Call" have no folded seat, so the values are exact sums over hand pairs
  const cfgU = { n: 2, stack: 100, model: CASH }, cfgR = { ...cfgU, rake: { rate: 0.05, cap: 3, growth: 1.7 } };
  const t0 = E.DeepTree(cfgU); t0.iterate(30); const pack = t0.pack();
  const u = E.DeepTree(cfgU), r = E.DeepTree(cfgR); u.load(pack); r.load(pack); u.evaluate(); r.evaluate();
  const keys = shows(r).filter(d => !d.allIn && d.players.length === 2).map(d => d.key);
  assert.ok(keys.length >= 3);
  let checked = 0;
  for (const key of keys) {
    const nr = r.nodes.find(d => d.type === 2 && d.key === key), nu = u.nodes.find(d => d.type === 2 && d.key === key);
    const labels = r.view(nr.id).line.filter(e => !e.auto).map(e => e.label), at = r.reachAt(labels);
    if (!at || at.id !== nr.id) continue;
    const [a, b] = nr.players, ra = at.reach[a] || new Float64Array(NC).fill(1), rb = at.reach[b] || new Float64Array(NC).fill(1);
    const mv = (x) => { const o = new Float64Array(NC); for (let y = 0; y < NC; y++) for (let h = 0; h < NC; h++) o[h] += MT[y * NC + h] * x[y]; return o; };
    const Rb = mv(rb), Ra = mv(ra), R = nr.rake, P = nr.pot, base = (p) => r.stacks[p] - r.dead[p] - nr.cb[p];
    let Z = 0, Zb = 0, tot = 0, totU = 0;
    for (let h = 0; h < NC; h++) { Z += pi[h] * ra[h] * Rb[h]; Zb += pi[h] * rb[h] * Ra[h]; tot += pi[h] * ra[h] * nr.B.V[a][h] + pi[h] * rb[h] * nr.B.V[b][h]; totU += pi[h] * ra[h] * nu.B.V[a][h] + pi[h] * rb[h] * nu.B.V[b][h]; }
    if (!(Z > 1e-9)) continue;
    assert.ok(Math.abs(Z - Zb) < 1e-12 * Z);
    // (the estimate's two shares add up to one to about 1e-9 of the pot: the equity tables are rounded)
    assert.ok(Math.abs(tot - (base(a) + base(b) + P - R) * Z) < 1e-6 * Z * P, key + ': raked values add up to P - R: ' + tot / Z + ' against ' + (base(a) + base(b) + P - R));
    assert.ok(Math.abs(totU - tot - R * Z) < 1e-6 * Z * R, key + ': the rake is R: ' + (totU - tot) / Z + ' against ' + R);
    // per hand: unraked minus raked value = R x the [0, 1] share against the opponent's range
    const e01 = r.estShare(nr.id, at.reach, true);
    for (const [p, Rq] of [[a, Rb], [b, Ra]]) for (let h = 0; h < NC; h++) {
      if (!(Rq[h] > 1e-12)) continue;
      const d = nu.B.V[p][h] - nr.B.V[p][h], want = R * e01[p][h] * Rq[h];
      assert.ok(Math.abs(d - want) < 1e-10 * (base(p) + P), key + ' seat ' + p + ' hand ' + h + ': ' + d + ' against ' + want);
    }
    checked++;
  }
  assert.ok(checked >= 2, checked + ' pots checked');
  // the [0, 1] share and the pot share of the estimate: each adds up to one pot over the two ranges
  const nd = shows(r).find(d => d.key === keys[0]), at = r.reachAt(r.view(nd.id).line.filter(e => !e.auto).map(e => e.label));
  for (const plainShare of [false, true]) {
    const s = r.estShare(nd.id, at.reach, plainShare); let tot = 0;
    for (const [p, q] of [[nd.players[0], nd.players[1]], [nd.players[1], nd.players[0]]]) { let num = 0, den = 0; const rp = at.reach[p] || new Float64Array(NC).fill(1); for (let h = 0; h < NC; h++) if (Number.isFinite(s[p][h])) { num += pi[h] * rp[h] * s[p][h]; den += pi[h] * rp[h]; } tot += num / den; }
    assert.ok(Math.abs(tot - 1) < 0.05, 'shares of the two ranges: ' + tot);
  }
  // a raked chart is a different game: its strategy moves; the unraked cash tree trains as before
  const a1 = E.DeepTree(cfgU), a2 = E.DeepTree(cfgR); a1.iterate(20); a2.iterate(20); assert.notEqual(a1.pack(), a2.pack());
  assert.ok(Number.isFinite(a2.exploitability()));
});

test('5.20 the growth table: a number, or {S: g} read in log S between depths and beyond the deepest two, the shallowest value below it, never below 1', () => {
  const G = E.deepGrowthAt, T = { 100: 1.3, 200: 1.7 }, lin = (S) => 1.3 + (1.7 - 1.3) * Math.log(S / 100) / Math.log(200 / 100);
  assert.equal(G(undefined, 150), 1); assert.equal(G(1.4, 20), 1.4); assert.equal(G(1, 250), 1);
  assert.equal(G(T, 100), 1.3); assert.equal(G(T, 200), 1.7); assert.equal(G(T, 50), 1.3); assert.equal(G(T, 5), 1.3);
  assert.equal(G(T, 150), lin(150)); assert.equal(G(T, 250), lin(250)); assert.ok(G(T, 250) > 1.7 && G(T, 150) > 1.3 && G(T, 150) < 1.7);
  const T4 = { 100: 1.3, 150: 1.5, 200: 1.7, 250: 1.8 };
  for (const [S, g] of Object.entries(T4)) assert.equal(G(T4, +S), g);
  assert.equal(G(T4, 120), 1.3 + (1.5 - 1.3) * Math.log(120 / 100) / Math.log(150 / 100));
  assert.equal(G(T4, 220), 1.7 + (1.8 - 1.7) * Math.log(220 / 200) / Math.log(250 / 200));
  assert.equal(G(T4, 300), 1.7 + (1.8 - 1.7) * Math.log(300 / 200) / Math.log(250 / 200));
  assert.equal(G({ 100: 1.2, 200: 1 }, 400), 1, 'never below 1'); assert.equal(G({ 120: 2 }, 250), 2);
  assert.equal(G({ '100': 1.3, '200': 1.7 }, 150), lin(150));
  // the tree reads the table at its depth (the mean stack with stacks per seat)
  assert.equal(E.DeepTree(cash({ stack: 150, rake: { rate: 0.05, cap: 3, growth: T } })).growth, lin(150));
  assert.equal(E.DeepTree(cash({ stacks: [100, 200, 150, 150, 150, 150], rake: { rate: 0.05, growth: T } })).growth, lin(150));
});

test('5.20 the provisional library web/lib_deeplib520.js: every chart loads into its tree and has the recorded exploitability; what it says about itself', { timeout: 1800000 }, (t) => {
  if (!E.DEEP_LIB520) { t.skip('web/lib_deeplib520.js is not here yet'); return; }
  const L = E.DEEP_LIB520;
  assert.equal(L.model, CASH); assert.equal(L.base.model, CASH); assert.ok(L.rake.rate > 0); assert.deepEqual(L.base.rake.rate, L.rake.rate);
  assert.deepEqual([...L.seats].sort(), [6, 8]); assert.ok(L.depths.includes(100));
  const unrle = (s) => { let o = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '.') { o += s[i + 1].repeat(L.alph.indexOf(s[i + 2]) + 4); i += 2; } else o += s[i]; } return o; };
  for (const n of L.seats) for (const S of L.depths) {
    const c = L.charts[n][S], m = E.DeepTree({ ...L.base, n, stack: S });
    m.load(unrle(c.data));
    const ex = m.exploitability();
    // recorded by tools/gen_deep520.js with node: exactly (tools/pf_ui520.js allows 1e-12 bb in the browser, whose Math.exp may differ)
    assert.equal(ex, c.meta.ex, n + ' seats ' + S + ' bb'); assert.ok(ex <= 0.002, n + ' seats ' + S + ' bb: ' + ex);
    assert.equal(c.meta.model, CASH); assert.deepEqual(c.meta.rake, L.rake); assert.equal(c.meta.growth, m.growth); assert.ok(c.meta.iterations > 0);
    assert.equal(m.straddle, false); assert.equal(m.maxIn, 3); assert.equal(m.cold, false); assert.deepEqual(Array.from(m.dead), new Array(n).fill(0));
  }
  if (L.provisional) { assert.equal(L.growth, 1); assert.deepEqual(L.depths, [100]); }
  const app = fs.readFileSync(path.join(src, 'web/app.js'), 'utf8');
  for (const s of ['EM.DEEP_LIB520', 'data-pf-src="cash"', 'Cash 100–250bb', 'id="cp-note"', 'Cash model cash-5.20-v1: no ante', 'no flop no drop', 'Non-all-in 5-bets exist only where they fit under 45% of the stack. Approximate; not a solve of the whole game.',
    'it is applied unchanged to re-raised, limped, multiway and straddled pots and to 8 seats (untested)', 'every cash depth (100–250 bb, no ante) lies beyond it', 'of the actual pot (no growth factor)', "src: '518'"]) assert.ok(app.includes(s), s);
  assert.ok(fs.readFileSync(path.join(src, 'tools/build.js'), 'utf8').includes("'lib_deeplib520'"));
});

test('5.20 tools/gen_deep520.js: a chart of a small spot (fixed iterations and the stop rule) and its file', { timeout: 1800000 }, (t) => {
  const dir = tmp(t), out = path.join(dir, 'c.json');
  const r = cp.spawnSync(process.execPath, [path.join(src, 'tools/gen_deep520.js'), 'chart', '--out', out, '--seats', '3', '--depth', '20', '--rate', '0.05', '--cap', '3', '--growth', '100:1.5,200:2', '--straddle'], { encoding: 'utf8', timeout: 1800000 });
  assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.deepEqual(j.cfg, { n: 3, stack: 20, model: CASH, rake: { rate: 0.05, cap: 3, growth: { 100: 1.5, 200: 2 } }, straddle: true });
  assert.ok(j.exploitabilityPacked <= 0.002 && j.meetsLimit); assert.equal(j.growth, 1.5); assert.equal(j.straddle, true);
  const m = E.DeepTree(j.cfg); m.load(j.pack); assert.equal(m.exploitability(), j.exploitabilityPacked);
  const r2 = cp.spawnSync(process.execPath, [path.join(src, 'tools/gen_deep520.js'), 'chart', '--out', out, '--seats', '3', '--depth', '20', '--iterations', '50'], { encoding: 'utf8', timeout: 600000 });
  assert.equal(r2.status, 0, r2.stderr); const j2 = JSON.parse(fs.readFileSync(out, 'utf8')); assert.equal(j2.iterations, 50); assert.deepEqual(j2.cfg, { n: 3, stack: 20, model: CASH });
  // fail loudly: a limit that cannot be reached
  const r3 = cp.spawnSync(process.execPath, [path.join(src, 'tools/gen_deep520.js'), 'chart', '--out', out + '.x', '--seats', '3', '--depth', '20', '--maxIter', '25', '--tol', '0.000001'], { encoding: 'utf8', timeout: 600000 });
  assert.equal(r3.status, 1); assert.match(r3.stderr, /0\.002 needed/); assert.ok(!fs.existsSync(out + '.x'));
});

test('5.20 tools/pf520.js: the C5 tree, the pot key, one small raked flop study (root values, E[R]), the fingerprints of the saved flops, the growth rule on recorded numbers', { timeout: 3600000 }, (t) => {
  const pf = require('../tools/pf520.js');
  // the C5 tree: raiser in position bets 33% on the flop, the caller only responds; 75% turn and river; raises 3x
  assert.deepEqual(pf.c5Sizes('ip'), { bet: [['', '33'], ['75', '75'], ['75', '75']], raise: [['3x', '3x'], ['3x', '3x'], ['3x', '3x']], donk: ['', '', ''] });
  assert.deepEqual(pf.c5Sizes('oop').bet[0], ['33', '33']);
  assert.equal(pf.C5.maxBets, 3); assert.equal(pf.C5.reraise, 'allin'); assert.equal(pf.C5.forceAllin, 0.2); assert.equal(pf.C5.iso, 1);
  assert.ok(pf.keyMatches('BTN Raise 2.5, BB Call', 'BTN Raise 2.5, BB Call 1.5')); assert.ok(pf.keyMatches('BTN Raise 2.5, BB Call 1.5', 'BTN Raise 2.5, BB Call 1.5'));
  assert.ok(!pf.keyMatches('BTN Raise 2.5, BB Call', 'BTN Raise 2.5, BB Call 1.5, SB Call 1')); assert.ok(!pf.keyMatches('BTN Raise', 'BTN Raise 2.5, BB Call 1.5'));
  // a small chart and two flops (few iterations: a test of the plumbing, not of the numbers)
  const dir = tmp(t), chart = path.join(dir, 'c.json');
  let r = cp.spawnSync(process.execPath, [path.join(src, 'tools/gen_deep520.js'), 'chart', '--out', chart, '--seats', '2', '--depth', '12', '--rate', '0.05', '--cap', '3', '--iterations', '100'], { encoding: 'utf8', timeout: 1800000 });
  assert.equal(r.status, 0, r.stderr);
  const study = (maxit) => cp.spawnSync(process.execPath, [path.join(src, 'tools/pf520.js'), 'flopstudy', chart, 'SB Raise 2.5, BB Call', '2', dir], { encoding: 'utf8', timeout: 3000000, env: { ...process.env, PF520_MAXIT: maxit } });
  const sf = path.join(dir, 'flopstudy-2seats-12bb.json'), fl = (i) => JSON.parse(fs.readFileSync(path.join(dir, 'flops-2seats-12bb', 'f00' + i + '.json'), 'utf8'));
  r = study('10');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const s = JSON.parse(fs.readFileSync(sf, 'utf8'));
  assert.equal(s.solves.length, 2); assert.deepEqual(s.rake, { rate: 0.05, cap: 3 }); assert.equal(s.pot, 'SB Raise 2.5, BB Call 1.5'); assert.equal(s.potBB, 5);
  // the heads-up solver rakes: every terminal of the flop pays between min(cap, rate P) and min(cap, rate (P + 2 stack))
  assert.equal(s.raked, true);
  const lo = Math.min(3, 0.05 * s.potBB), hi = Math.min(3, 0.05 * (s.potBB + 2 * s.stackBB));
  s.solves.forEach((x, i) => {
    assert.ok(x.iterations <= 10); assert.equal(x.raked, true); assert.match(x.fingerprint, /^[0-9a-f]{64}$/); assert.equal(fl(i).fingerprint, x.fingerprint);
    // E[R] again from the stored sums of evalRoot per hand class (num, den) and each seat's reach
    const y = s.results[i], V = (p) => { let a = 0, b = 0; for (let h = 0; h < NC; h++) { a += s.ref.seats[p].reach[h] * y.num[p][h]; b += s.ref.seats[p].reach[h] * y.den[p][h]; } return a / b; };
    assert.ok(Math.abs(-(V(s.ref.oop) + V(s.ref.ip)) - x.ER) < 1e-12, 'E[R] from num and den');
    assert.ok(x.ER > lo - 1e-6 && x.ER < hi + 1e-6, 'expected rake ' + x.ER + ' in [' + lo + ', ' + hi + ']');
  });
  // a rerun reuses the saved flops (same fingerprint); another stop rule solves them again
  r = study('10');
  assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /2 of 2 flops reused \(same fingerprint\)/); assert.ok(!/solved again/.test(r.stdout));
  assert.deepEqual(JSON.parse(fs.readFileSync(sf, 'utf8')).solves, s.solves);
  r = study('5');
  assert.equal(r.status, 0, r.stdout + r.stderr); assert.equal((r.stdout.match(/is not a solve of this job \(another fingerprint\): solved again/g) || []).length, 2, r.stdout);
  const s5 = JSON.parse(fs.readFileSync(sf, 'utf8'));
  s5.solves.forEach((x, i) => { assert.notEqual(x.fingerprint, s.solves[i].fingerprint); assert.equal(fl(i).fingerprint, x.fingerprint); });
  // the fingerprint covers the pot, the ranges, the rake, the cards and the weight; it survives the job file (JSON)
  const job = { id: 'f000', ref: s.ref, cards: s.results[0].cards, w: s.results[0].w, rake: s.rake }, fp = pf.fingerprint(job);
  assert.equal(pf.fingerprint(JSON.parse(JSON.stringify(job))), fp);
  const seat = (p, f) => ({ ...s.ref.seats, [p]: { ...s.ref.seats[p], reach: s.ref.seats[p].reach.map(f) } });
  for (const o of [{ ref: { ...s.ref, pot: 2 } }, { ref: { ...s.ref, stack: 11 } }, { ref: { ...s.ref, raiser: 'limp' } }, { ref: { ...s.ref, seats: seat(s.ref.ip, (v, h) => (h === 0 ? v / 2 : v)) } },
    { rake: { rate: 0.05 } }, { rake: undefined }, { cards: s.results[1].cards }, { w: job.w + 1 }]) assert.notEqual(pf.fingerprint({ ...job, ...o }), fp, JSON.stringify(Object.keys(o)));
  // the growth rule on recorded numbers: g = E[R] / (rate P), flop-weighted, halves, the table rounded to 0.1, never below 1
  const gd = tmp(t), mk = (S, ers) => ({ n: 6, stack: S, pot: 'BTN Raise 2.5, BB Call 1.5', potBB: 5.5, rake: { rate: 0.05, cap: 3 }, raked: true, cfg: {}, solves: ers.map((ER, i) => ({ i, w: i + 1, ER })) });
  fs.writeFileSync(path.join(gd, 'flopstudy-6seats-100bb.json'), JSON.stringify(mk(100, [0.4, 0.5, 0.6, 0.3])));
  fs.writeFileSync(path.join(gd, 'flopstudy-6seats-200bb.json'), JSON.stringify(mk(200, [0.7, 0.6, 0.8, 0.9])));
  r = cp.spawnSync(process.execPath, [path.join(src, 'tools/pf520.js'), 'growth', gd], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const g = JSON.parse(fs.readFileSync(path.join(gd, 'growth.json'), 'utf8')), wm = (a) => a.reduce((s, x, i) => s + (i + 1) * x, 0) / a.reduce((s, x, i) => s + i + 1, 0);
  const g100 = wm([0.4, 0.5, 0.6, 0.3]) / (0.05 * 5.5), g200 = wm([0.7, 0.6, 0.8, 0.9]) / (0.05 * 5.5), at = (S) => g100 + (g200 - g100) * Math.log(S / 100) / Math.log(2);
  assert.equal(g.measured[100].g, g100); assert.equal(g.measured[200].g, g200);
  assert.equal(g.measured[100].even.flops, 2); assert.equal(g.measured[100].even.g, ((1 * 0.4 + 3 * 0.6) / 4) / (0.05 * 5.5)); assert.equal(g.measured[100].odd.g, ((2 * 0.5 + 4 * 0.3) / 6) / (0.05 * 5.5));
  const r1 = (x) => Math.max(1, Math.round(x * 10) / 10);
  assert.deepEqual(g.table, { 100: r1(g100), 150: r1(at(150)), 200: r1(g200), 250: r1(at(250)) }); assert.deepEqual(g.untested, [250]); assert.equal(g.seats, 6);
  // by seats and depth: other seat counts are ignored (--seats chooses, default 6); two studies of one seat count and
  // depth, or 100 and 200 bb studies of different pots or rakes, are refused
  const gw = (...a) => cp.spawnSync(process.execPath, [path.join(src, 'tools/pf520.js'), 'growth', gd, ...a], { encoding: 'utf8' });
  fs.writeFileSync(path.join(gd, 'flopstudy-8seats-100bb.json'), JSON.stringify({ ...mk(100, [2, 2]), n: 8 }));
  r = gw(); assert.equal(r.status, 0, r.stderr); const g2 = JSON.parse(fs.readFileSync(path.join(gd, 'growth.json'), 'utf8'));
  assert.deepEqual(g2.table, g.table); assert.deepEqual(g2.ignored, ['8seats-100bb']); assert.equal(g2.measured[100].g, g100);
  r = gw('--seats', '8'); assert.equal(r.status, 1); assert.match(r.stderr, /growth needs the 8-seat flop studies at 100 and 200 bb \(found 100 bb; other seat counts ignored: 6seats-100bb, 6seats-200bb\)/);
  fs.writeFileSync(path.join(gd, 'flopstudy-6seats-200bb-copy.json'), JSON.stringify(mk(200, [0.7])));
  r = gw(); assert.equal(r.status, 1); assert.match(r.stderr, /two flop studies for 6 seats at 200 bb/); fs.unlinkSync(path.join(gd, 'flopstudy-6seats-200bb-copy.json'));
  for (const o of [{ pot: 'BTN Raise 2.5, BB Call 1.5, SB Call 2' }, { rake: { rate: 0.05 } }]) {
    fs.writeFileSync(path.join(gd, 'flopstudy-6seats-200bb.json'), JSON.stringify({ ...mk(200, [0.7]), ...o }));
    r = gw(); assert.equal(r.status, 1); assert.match(r.stderr, new RegExp('the 6-seat flop studies at 100 and 200 bb have different ' + Object.keys(o)[0] + 's'));
  }
  fs.writeFileSync(path.join(gd, 'flopstudy-6seats-200bb.json'), JSON.stringify({ ...mk(200, [0.7]), raked: false }));
  r = cp.spawnSync(process.execPath, [path.join(src, 'tools/pf520.js'), 'growth', gd], { encoding: 'utf8', env: { ...process.env, PF520_UNRAKED: '' } });
  assert.equal(r.status, 1); assert.match(r.stderr, /did not rake/);
});

test('5.20 deepToPostflop (web/app.js): a cash chart sends its rake {rate, cap} to the flop solver and says it rakes the actual pot; other charts clear it', () => {
  const vm = require('node:vm'), app = fs.readFileSync(path.join(src, 'web/app.js'), 'utf8');
  const block = app.slice(app.indexOf('function deepToPostflop()'), app.indexOf('function deepToRiver()'));
  const run = (cfg, PO) => {
    const m = E.DeepTree(cfg), line = [];
    let id = 0; for (const re of [/^Raise /, /^Call /]) { const nd = m.nodes[id], a = nd.acts.find(x => re.test(x.label)); line.push({ x: nd.x, kind: a.kind, label: a.label }); id = m.resolve(a.child); }
    const b = { EM: E, deepSol: () => ({ m, lib: 100, cfg: {} }), DP: { line }, PO: { icm: {}, payoff: 'chip', treePicked: true, ...PO }, PT: {}, TREES: {}, NATIVE: true, deepCrumbs: () => [{ text: 'SB raise' }], setTab: () => {} };
    vm.runInNewContext(block + '\ndeepToPostflop();', b); return b.PO;
  };
  let PO = run({ n: 2, stack: 100, model: CASH, rake: { rate: 0.05, cap: 3, growth: 1.7 } }, {});
  assert.equal(JSON.stringify(PO.rake), '{"rate":0.05,"cap":3}'); assert.equal(PO.linkName, 'From preflop: SB raise (cash 100bb) · rake 5% capped at 3 bb of the actual pot (no growth factor)');
  PO = run({ n: 2, stack: 100, model: CASH, rake: { rate: 0.1 } }, {});
  assert.equal(JSON.stringify(PO.rake), '{"rate":0.1}'); assert.match(PO.linkName, /rake 10%, no cap of the actual pot \(no growth factor\)$/);
  PO = run({ n: 2, stack: 100, anteType: 'none' }, { rake: { rate: 0.05 } }); assert.equal(PO.rake, null); assert.equal(PO.linkName, 'From preflop: SB raise (100bb)');
  PO = run({ n: 2, stack: 100, anteType: 'none' }, {}); assert.equal('rake' in PO, false, 'a 5.18 chart adds no rake key');
  PO = run({ n: 2, stack: 100, model: CASH }, {}); assert.equal('rake' in PO, false);
});

test('5.20 the interface in Chromium: tools/pf_ui519.js (with the custom 15–100bb solve) and tools/pf_ui520.js (the cash source)', { timeout: 3600000 }, (t) => {
  try { require.resolve('playwright'); } catch (e) { t.skip('Playwright is not installed'); return; }
  if (!E.DEEP_LIB520) { t.skip('web/lib_deeplib520.js is not here yet'); return; }
  const dir = tmp(t), b = cp.spawnSync(process.execPath, [path.join(src, 'tools/build.js'), dir], { encoding: 'utf8' });
  assert.equal(b.status, 0, b.stderr);
  const page = path.join(dir, 'EightMax-Offline.html');
  assert.ok(fs.readFileSync(page, 'utf8').includes('EM.DEEP_LIB520 = '));
  for (const tool of ['pf_ui519.js', 'pf_ui520.js']) {
    const r = cp.spawnSync(process.execPath, [path.join(src, 'tools', tool), page, path.join(dir, tool + '.json')], { encoding: 'utf8', timeout: 3000000 });
    assert.equal(r.status, 0, tool + '\n' + r.stdout.slice(-3000) + r.stderr.slice(-2000));
  }
});
