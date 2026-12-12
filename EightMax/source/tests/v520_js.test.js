'use strict';
// EightMax 5.20 (cash games, cash-5.20-v1): the JavaScript side. The rake rows of tests/v520-tables.json through
// EM.potLayers / EM.rakedLayers and EM.awardPots (layers within 1e-12 relative, the nets, the section-1 invariant);
// the straddle rows through the JavaScript tree; cashKey; nativeSpec of cash studies (protocol 5, baseProtocol, the
// cash object) and its refusals; the checkpoint engine multiway-cash-5.20-v1 and its refusals (and 5.19 refusing it);
// gameHash of every fixture spec equal to 5.19's; the magics and header fields of exports and the readers' refusals;
// a cash study through the desktop host's checkpoint verifier; and JavaScript against native bit for bit for raked
// specs of protocols 1, 3 and 4 and straddled specs of protocols 3 and 4, both directions (tests/v31 pattern).
// The 5.19 comparisons read the 5.19 web directory (EM_TEST_OLD_WEB, default /home/user/old519/source/web) in a
// child process. The native comparisons need the 5.20 native engine: they are skipped, with the reason, while
// EM_TEST_MWCLI (or the test build) refuses protocol 5 (Unsupported native protocol version); any other failure of
// the probe fails them.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process');
const E = require('../tools/loadlib');
for (const l of ['lib_runouts', 'lib_wide', 'lib_river', 'lib_river_ui', 'lib_archive', 'lib_dashboard', 'lib_select']) require('../web/' + l + '.js');
const T = require('./v520-tables.json');
const g48 = require('../tools/games48.js');
const OLD = process.env.EM_TEST_OLD_WEB || '/home/user/old519/source/web';
const oldSkip = fs.existsSync(path.join(OLD, 'lib_wide.js')) ? false : 'the 5.19 web directory ' + OLD + ' is not available (set EM_TEST_OLD_WEB)';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'em520js-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const STRADDLE_ONLY = '5.20 supports a 2 bb straddle by the first seat to act only';
const none = { bets: '', raises: '', maxBets: 1 };
const game = (key, over = {}) => ({ ...g48.base, ...g48.byKey[key][2], privateSeed: 1, ...over });
const pf = (n, over = {}) => ({ preflop: { mode: 'linked', opens: '2', raises: '3x,a', maxBets: 3, limps: true }, board: '', dealt: n, common: 0, stacks: Array(n).fill(100), anteType: 'none',
  ranges: Array(n).fill('random'), privateMode: 'sampled', abstraction: 'exact', traversal: 'external', evaluationDeals: 128, privateSeed: 1,
  streets: { flop: { bets: '50', raises: '', maxBets: 1 }, turn: none, river: none }, ...over });
const pf3full = { preflop: { mode: 'linked', opens: '2.5,a', raises: 'a', maxBets: 2, limps: false }, board: '', dealt: 3, common: 0, stacks: [10, 10, 10], anteType: 'none',
  ranges: ['random', 'random', 'random'], privateMode: 'sampled', abstraction: 'exact', traversal: 'full', evaluationDeals: 128, privateSeed: 1, streets: { flop: none, turn: none, river: none } };
const straddle = { seat: 0, amount: 2 };
const close = (a, b, rel = 1e-12) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(b));
const header = u8 => { const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); return JSON.parse(Buffer.from(u8.subarray(12, 12 + dv.getUint32(8, true))).toString()); };
const headerText = u8 => { const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); return Buffer.from(u8.subarray(12, 12 + dv.getUint32(8, true))).toString(); };
const magic = u8 => Buffer.from(u8.subarray(0, 5)).toString();
// an independent FNV-1a 64 (BigInt.asUintN over the UTF-8 bytes) for the cashKey check
const fnv = text => { let h = 0xcbf29ce484222325n; for (const b of Buffer.from(text)) h = BigInt.asUintN(64, (h ^ BigInt(b)) * 0x100000001b3n); return h.toString(16).padStart(16, '0'); };
const childJSON = (code, args = []) => JSON.parse(cp.execFileSync(process.execPath, ['-e', code, ...args], { maxBuffer: 1 << 28 }).toString());

// ---------------------------------------------------------------- the rake rule
// the uncalled excess is never raked: the returned entry b (the single top contributor's excess) is the last entry
// and the last layer holds it unscaled, after the entries merged before it (same eligible list) scaled by f; the
// same layer with b scaled by f differs, so the check can fail
function returnedUnscaled(x, b) {
  const before = x.before, i = before.indexOf(b), last = x.pots[x.pots.length - 1];
  const same = e => e.eligible.length === b.eligible.length && e.eligible.every((s, k) => s === b.eligible[k]);
  if (i !== before.length - 1 || !same(last)) return false;
  let j = i, sum = null;
  while (j > 0 && same(before[j - 1])) j--;
  for (let k = j; k < i; k++) sum = sum === null ? before[k].amount * x.f : sum + before[k].amount * x.f;
  const want = sum === null ? b.amount : sum + b.amount, scaled = sum === null ? b.amount * x.f : sum + b.amount * x.f;
  return last.amount === want && last.amount !== scaled;
}
test('rake rows of tests/v520-tables.json through EM.potLayers, EM.rakedLayers and EM.awardPots', () => {
  assert.ok(T.rake.length >= 16);
  for (const r of T.rake) {
    const live = r.live, liveCount = live.filter(Boolean).length, raked = !(r.preflopStart && r.length === 0 && liveCount === 1);
    assert.equal(raked, r.raked, r.name + ': no flop, no drop');
    const rake = { rate: r.rate, ...(r.cap != null ? { cap: r.cap } : {}) }, arg = raked ? rake : undefined;
    const pots = E.potLayers(r.committed, live, r.common, arg), x = E.rakedLayers(r.committed, live, r.common, arg);
    assert.deepEqual(x.pots, pots, r.name + ': potLayers with a rake = rakedLayers().pots');
    assert.equal(pots.length, r.layers.length, r.name + ': layer count');
    pots.forEach((p, i) => { assert.ok(close(p.amount, r.layers[i].amount), r.name + ': layer ' + i + ' ' + p.amount + ' vs ' + r.layers[i].amount); assert.deepEqual(p.eligible, r.layers[i].eligible, r.name + ': eligible ' + i); });
    assert.equal(x.raked, r.raked, r.name + ': raked flag');
    assert.ok(close(x.rake, r.R), r.name + ': R ' + x.rake + ' vs ' + r.R);
    if (r.T != null) assert.ok(close(x.T, r.T), r.name + ': T');
    if (r.f != null) assert.ok(close(x.f, r.f), r.name + ': f');
    if (r.before) {
      assert.equal(x.before.length, r.before.length, r.name + ': unmerged entries');
      x.before.forEach((b, i) => { assert.ok(close(b.amount, r.before[i].amount), r.name + ': unmerged ' + i); assert.deepEqual(b.eligible, r.before[i].eligible); assert.equal(b.returned, !!r.before[i].returned, r.name + ': returned ' + i); });
    }
    if (raked) {
      assert.ok(x.rake >= 0 && (r.cap == null || x.rake <= r.cap), r.name + ': 0 <= R <= cap');
      for (const b of x.before.filter(b => b.returned)) assert.ok(returnedUnscaled(x, b), r.name + ': the returned excess is not raked');
    } else assert.equal(x.rake, 0);
    const award = E.awardPots(pots, r.scores, r.committed.map(() => 0)), net = Array.from(award, (v, i) => v - r.committed[i]);
    net.forEach((v, i) => assert.ok(close(v, r.net[i], 1e-12), r.name + ': net ' + i + ' ' + v + ' vs ' + r.net[i]));
    const sum = net.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - (r.common - x.rake)) <= 1e-12 * Math.max(1, x.T || 0), r.name + ': invariant ' + sum + ' vs ' + (r.common - x.rake));
  }
  // undefined runs the unraked code; a raked terminal with T <= EPS takes it too
  assert.deepEqual(E.potLayers([3, 3], [true, true], 1), E.potLayers([3, 3], [true, true], 1, undefined));
  const zero = E.rakedLayers([0, 0], [true, false], 0, { rate: 0.1 });
  assert.equal(zero.raked, false); assert.equal(zero.rake, 0); assert.deepEqual(zero.pots, E.potLayers([0, 0], [true, false], 0));
});
test('the uncalled excess is never raked: random terminals through EM.rakedLayers', () => {
  let seed = 520, returned = 0; const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296, pick = a => a[Math.floor(rnd() * a.length)];
  for (let c = 0; c < 3000; c++) {
    const n = 2 + Math.floor(rnd() * 5), committed = Array.from({ length: n }, () => pick([0, 0.5, 1, 2, 3.5, 6, 10, 25]));
    const live = committed.map(() => rnd() < 0.7); if (!live.some(Boolean)) live[Math.floor(rnd() * n)] = true;
    const common = pick([0, 0, 0.3, 1.5]), rake = { rate: 0.01 + 0.24 * rnd(), ...(rnd() < 0.5 ? { cap: pick([0.5, 1, 3]) } : {}) };
    const x = E.rakedLayers(committed, live, common, rake), top = Math.max(...committed), owner = committed.indexOf(top);
    const unique = top > 0 && committed.filter(v => v === top).length === 1, second = Math.max(0, ...committed.filter(v => v !== top));
    // the returned entry, derived from the commitments alone
    assert.deepEqual(x.before.filter(b => b.returned).map(b => [b.amount, b.eligible]), unique ? [[top - second, [owner]]] : [], JSON.stringify(committed));
    if (!x.raked) { assert.deepEqual(x.pots, E.potLayers(committed, live, common)); continue; }
    for (const b of x.before.filter(b => b.returned)) { returned++; assert.ok(returnedUnscaled(x, b), JSON.stringify([committed, live, common, rake])); }
    const total = committed.reduce((a, v) => a + v, 0) + common, sum = x.pots.reduce((a, p) => a + p.amount, 0);
    assert.ok(Math.abs(sum - (total - x.rake)) <= 1e-12 * Math.max(1, total), 'the layers hold everything but the rake');
  }
  assert.ok(returned > 500, 'terminals with a returned excess: ' + returned);
});
test('without a rake EM.potLayers gives the layers of 5.19 (5.19 web directory, child process)', { skip: oldSkip }, () => {
  const inputs = T.rake.map(r => [r.committed, r.live, r.common]).concat([[[5, 5, 5], [true, true, true], 0], [[12.5, 3, 40, 3], [true, false, true, true], 1.2]]);
  const code = "require(process.argv[1]+'/lib_pots.js');process.stdout.write(JSON.stringify(JSON.parse(process.argv[2]).map(a=>EM.potLayers(...a))))";
  assert.deepEqual(childJSON(code, [OLD, JSON.stringify(inputs)]), inputs.map(a => E.potLayers(...a)));
});

// ---------------------------------------------------------------- the straddle rule
const kind = label => /^Fold/.test(label) ? 'fold' : /^Call/.test(label) ? 'call' : /^Check/.test(label) ? 'check' : 'raise';
test('straddle rows of tests/v520-tables.json through the JavaScript tree', () => {
  for (const r of T.straddle) {
    const n = r.n, stacks = r.stacks || Array(n).fill(100), cfg = pf(n, { stacks, cash: { straddle: r.straddle || straddle } });
    if (r.refused) {
      if (r.posted) {   // the page always posts [2, 0, ..., 0.5, 1]; a different posted is refused by the native engine (below)
        assert.deepEqual(E.MultiwayGame(pf(n, { cash: { straddle } })).nativeSpec().rules.posted, [2, ...Array(n - 3).fill(0), 0.5, 1], r.name);
        continue;
      }
      assert.throws(() => E.MultiwayGame(cfg), e => e.message === r.refused, r.name);
      continue;
    }
    const g = E.MultiwayGame(cfg), spec = g.nativeSpec();
    assert.equal(spec.protocol, 5); assert.equal(spec.baseProtocol, 4); assert.deepEqual(spec.cash, { model: 'cash-5.20-v1', straddle: { seat: 0, amount: 2 } });
    assert.deepEqual(spec.rules.posted, r.posted, r.name + ': posted');
    const root = g.view([]);
    assert.equal(root.seat, r.firstActor, r.name + ': first actor');
    assert.equal(root.actions[1].label, 'Call ' + (r.price - r.posted[r.firstActor]), r.name + ': price (the call is the price less the posted blind)');
    assert.equal(r.price + r.fullRaise, r.minRaiseTo, r.name + ': table');
    assert.equal(root.actions[2].label, 'Raise to ' + r.minRaiseTo, r.name + ': an open of 2 becomes the minimum raise to 4');
    assert.equal(E.MultiwayGame({ ...cfg, preflop: { ...cfg.preflop, opens: '3,3.5' } }).view([]).actions.length, 3, r.name + ': opens below 4 merge into one raise to 4');
    // everybody calls: the straddler acts last with its option
    let steps = [], v = root;
    while (v.kind === 'player' && v.seat !== r.actsLastPreflop) { steps.push(v.actions.findIndex(a => kind(a.label) === 'call')); v = g.view(steps); }
    assert.equal(v.seat, r.actsLastPreflop, r.name + ': acts last');
    assert.deepEqual(v.actions.map(a => kind(a.label)), r.straddlerOptionAfterCalls, r.name + ': option');
    // the straddler checks: the flop is dealt and the postflop order is unchanged
    const flop = g.view(steps.concat(0, { cards: [0, 1, 2] }));
    assert.equal(flop.seat, +/seat (\d+)/.exec(r.postflopFirst)[1], r.name + ': postflop first');
    const plainFlop = E.MultiwayGame(pf(n, { stacks })).view([...Array(n - 1).fill(1), 0, { cards: [0, 1, 2] }]);
    assert.equal(flop.seat, plainFlop.seat, r.name + ': postflop order as without a straddle');
    // noLimp: nobody may call the straddle, the big blind included
    const nl = E.MultiwayGame({ ...cfg, preflop: { ...cfg.preflop, limps: false } });
    assert.deepEqual(nl.view([]).actions.map(a => kind(a.label)), r.noLimpFirstActorActions, r.name + ': noLimp');
    let p = [], w = nl.view(p);
    while (w.kind === 'player' && w.seat !== n - 1) { p.push(0); w = nl.view(p); }
    assert.deepEqual(w.actions.map(a => kind(a.label)), ['fold', 'raise'], r.name + ': noLimp, big blind');
  }
});

// ---------------------------------------------------------------- cashKey
test('cashKey: the three rows of tests/v520-tables.json', () => {
  for (const r of T.cashKey) {
    const cash = { ...(r.rake ? { rake: r.rake } : {}), ...(r.straddle ? { straddle: r.straddle } : {}) };
    assert.equal(E.cashKeyText(cash), r.text);
    assert.equal(E.cashKey(cash), fnv(r.text));
    assert.match(E.cashKey(cash), /^[0-9a-f]{16}$/);
  }
  assert.equal(E.cashKeyText({ rake: { rate: 0.05, cap: 1 }, straddle }), 'rate=3fa999999999999a;cap=3ff0000000000000;straddle=0:4000000000000000');
  // the key of a study is the key of its spec's cash object
  const g = E.MultiwayGame(game('hu-river', { cash: { rake: { rate: 0.05, cap: 1 } } }));g.iterate(3);
  assert.equal(header(g.exportNative()).payoffKey, E.cashKey(g.nativeSpec().cash));
});

// ---------------------------------------------------------------- nativeSpec
test('nativeSpec: protocol 5 with baseProtocol and the cash object only for cash studies (bases 1, 3, 4)', () => {
  const cases = [[game('hu-river'), 4], [game('hu-river', { traversal: 'full' }), 1], [game('flop6', { abstraction: 'compact', traversal: 'full' }), 1],
    [pf3full, 3], [pf(4), 4], [game('river3-chip', { traversal: 'full', riverStrata: true, batchDeals: 4 }), 3]];
  for (const [cfg, base] of cases) {
    const plain = E.MultiwayGame(cfg).nativeSpec();
    assert.equal(plain.protocol, base); assert.ok(!('baseProtocol' in plain) && !('cash' in plain));
    for (const cash of [{ rake: { rate: 0.05, cap: 1 } }, { rake: { rate: 0.1 } }, ...(cfg.preflop ? [{ straddle }, { rake: { rate: 0.05, cap: 3 }, straddle }] : [])]) {
      const spec = E.MultiwayGame({ ...cfg, cash }).nativeSpec();
      assert.equal(spec.protocol, 5); assert.equal(spec.baseProtocol, base);
      assert.deepEqual(spec.cash, { model: 'cash-5.20-v1', ...(cash.rake ? { rake: cash.rake } : {}), ...(cash.straddle ? { straddle } : {}) });
      // the keys of the plain spec, in its order, with baseProtocol and cash after protocol
      const keys = Object.keys(plain), at = keys.indexOf('protocol');
      assert.deepEqual(Object.keys(spec), [...keys.slice(0, at + 1), 'baseProtocol', 'cash', ...keys.slice(at + 1)]);
      assert.notEqual(spec.studyId, plain.studyId);
      // withStudyId hashes the spec (the cash object included) without device, gpuMiB and state
      const { device, gpuMiB, state, studyId, ...rest } = spec, text = JSON.stringify(rest); let hi = 0x811c9dc5, lo = 0x9e3779b9;
      for (let i = 0; i < text.length; i++) { hi = Math.imul(hi ^ text.charCodeAt(i), 16777619); lo = Math.imul(lo ^ text.charCodeAt(i), 1597334677); }
      assert.equal(studyId, [hi, lo].map(v => (v >>> 0).toString(16).padStart(8, '0')).join(''));
      if (!cash.rake && !cash.straddle) continue;
      for (const k of keys) if (!['protocol', 'studyId', 'nodes', 'rules'].includes(k)) assert.deepEqual(spec[k], plain[k], k);
      if (cash.rake && !cash.straddle && spec.rules) assert.deepEqual(spec.rules, plain.rules, 'a rake leaves the rules unchanged');
      if (cash.straddle) {
        // base 4: the whole posted array (no antes here: the stacks are behind); base 3: the root of the JavaScript tree
        const st = cfg.stacks, n = st.length, posted = [2, ...Array(n - 3).fill(0), Math.min(st[n - 2], 0.5), Math.min(st[n - 1], 1)], root = E.MultiwayGame({ ...cfg, cash }).view([]);
        assert.equal(cfg.anteType, 'none');
        if (spec.rules) assert.deepEqual(spec.rules.posted, posted, 'posted with a straddle');
        else assert.equal(spec.nodes[0][1], 1, 'the root node: seat 1 acts first');
        assert.equal(root.seat, 1); assert.equal(root.pot, posted.reduce((a, b) => a + b, 0)); assert.deepEqual(root.behind, st.map((v, i) => v - posted[i]));
        assert.ok(root.actions.some(a => a.label === 'Raise to 4'), 'the price 2 and a full raise of 2');
      }
    }
  }
  // a base 1 spec carries the raked pots of the JavaScript tree: 5% capped at 1 bb of T = 10, 20 and 50 bb
  const spec = E.MultiwayGame(game('hu-river', { traversal: 'full', cash: { rake: { rate: 0.05, cap: 1 } } })).nativeSpec();
  const term = spec.nodes.filter(x => x[0] === 2).map(x => x[2].reduce((s, p) => s + p[0], 0) - x[1].reduce((a, b) => a + b, 0));
  for (const d of term) assert.ok([10 - 0.5, 10 - 1, 10 - 1].some(v => close(d, v)), 'dead money minus rake: ' + d);
  assert.ok(term.some(d => close(d, 9.5)) && term.some(d => close(d, 9)));
});
test('cash rules are refused with a message where the design refuses them', () => {
  const hu = game('hu-river'), bad = [
    [{ ...hu, cash: {} }, /need a rake/], [{ ...hu, cash: null }, /need a rake/], [{ ...hu, cash: { rake: { rate: 0.05 }, ante: 1 } }, /need a rake/],
    [{ ...hu, cash: { rake: { rate: 0 } } }, /must be above 0 and at most 0.25/], [{ ...hu, cash: { rake: { rate: 0.26 } } }, /must be above 0 and at most 0.25/],
    [{ ...hu, cash: { rake: { rate: NaN } } }, /must be above 0 and at most 0.25/], [{ ...hu, cash: { rake: { rate: '0.05' } } }, /must be above 0 and at most 0.25/],
    [{ ...hu, cash: { rake: { rate: 0.05, rakeback: 1 } } }, /The rake takes a rate and a cap \(bb\) only/], [{ ...hu, cash: { rake: 0.05 } } , /The rake takes a rate and a cap/],
    [{ ...hu, cash: { rake: { rate: 0.05, cap: 0 } } }, /must be a positive number of bb/], [{ ...hu, cash: { rake: { rate: 0.05, cap: Infinity } } }, /must be a positive number of bb/],
    [{ ...hu, cash: { rake: { rate: 0.05, cap: -1 } } }, /must be a positive number of bb/],
    [{ ...game('river3-chip'), icm: { payouts: [50, 30, 20] }, cash: { rake: { rate: 0.05 } } }, /cannot be combined with a tournament payoff/],
    [{ ...pf(4), icm: { payouts: [50, 30, 20], others: [] }, cash: { straddle } }, /cannot be combined with a tournament payoff/],
    [{ ...pf(4), preflop: { mode: 'shove' }, cash: { rake: { rate: 0.05 } } }, /not available in shove\/call studies/],
    [{ ...hu, cash: { straddle } }, new RegExp(STRADDLE_ONLY)], [{ ...pf(2), cash: { straddle } }, new RegExp(STRADDLE_ONLY)],
    [{ ...pf(4), cash: { straddle: { seat: 0, amount: 2, size: 1 } } }, new RegExp(STRADDLE_ONLY)],
    [{ ...pf(3), stacks: [2.05, 50, 50], anteType: 'classic', cash: { straddle } }, /The straddler needs more than 2 bb/]];
  for (const [cfg, re] of bad) assert.throws(() => E.MultiwayGame(cfg), re, JSON.stringify(cfg.cash));
  // a cap of null is no cap; the spec then has no cap key
  assert.deepEqual(E.MultiwayGame({ ...hu, cash: { rake: { rate: 0.05, cap: null } } }).nativeSpec().cash, { model: 'cash-5.20-v1', rake: { rate: 0.05 } });
  // the straddler with exactly 2.1 bb after its ante is accepted
  assert.equal(E.MultiwayGame({ ...pf(3), stacks: [2.2, 50, 50], anteType: 'classic', cash: { straddle } }).nativeSpec().rules.posted[0], 2);
});
test('the timed algorithm selection names its metric for raked games (two seats: NashConv / 2)', async () => {
  const sel = async cfg => (await E.selectByTrials({ ...cfg, traversal: 'external', weighting: 'uniform', regretMatching: 'standard' }, async g => { g.iterate(16); return { seconds: 0.01, backend: 'test budget' }; })).metric;
  const rake = { cash: { rake: { rate: 0.05, cap: 1 } } };
  assert.equal(await sel(game('hu-river', rake)), 'exact NashConv / 2 (raked game: not constant-sum, not exploitability)');
  assert.equal(await sel(game('river3-chip', rake)), 'exact finite-game largest unilateral gain (raked game: not constant-sum)');
  assert.equal(await sel(game('hu-river')), 'exact exploitability'); assert.equal(await sel(game('river3-chip')), 'exact finite-game largest unilateral gain');
});
test('utility, view and diagnostics of a raked study name the rake', () => {
  const g = E.MultiwayGame(game('hu-river', { cash: { rake: { rate: 0.05, cap: 1 } } })); g.iterate(20);
  const m = g.metrics(128);
  assert.deepEqual(m.rake, { model: 'cash-5.20-v1', rate: 0.05, cap: 1 }); assert.equal(m.utility, 'chips'); assert.equal(m.convention, 'chips collected after rake (cash-5.20-v1)');
  const t = g.view([0, 0]); assert.equal(t.kind, 'terminal'); assert.equal(t.rake, 0.5);
  const allIn = g.view([0, 2, 1]); assert.equal(allIn.kind, 'terminal'); assert.equal(allIn.rake, 1);
  assert.match(g.diagnostics().measures.quality, /raked game: not constant-sum/);
  const plain = E.MultiwayGame(game('hu-river')); plain.iterate(20);
  assert.ok(!('rake' in plain.metrics(128)) && !('convention' in plain.metrics(128)) && !('rake' in plain.view([0, 0])));
  // no flop, no drop: a preflop fold-out reports rake 0, a preflop all-in a positive rake
  const p = E.MultiwayGame(pf(3, { stacks: [20, 20, 20], cash: { rake: { rate: 0.05, cap: 3 } } }));
  const out = p.view([0, 0]); assert.equal(out.kind, 'terminal'); assert.equal(out.rake, 0); assert.deepEqual(out.pots, [{ amount: 1.5, eligible: [2] }]);
  const exact = E.MultiwayGame(game('hu-river', { privateMode: 'exact', cash: { rake: { rate: 0.05, cap: 1 } } })); exact.iterate(5);
  assert.equal(exact.view([0, 0]).rake, 0.5); assert.deepEqual(exact.metrics().rake, { model: 'cash-5.20-v1', rate: 0.05, cap: 1 });
});

// ---------------------------------------------------------------- checkpoints
test('checkpoint engine: multiway-cash-5.20-v1 for cash studies, refused without cfg.cash and cfg.cash under any other engine', async () => {
  const cfg = game('hu-river', { cash: { rake: { rate: 0.05, cap: 1 } } }), g = E.MultiwayGame(cfg); g.iterate(30);
  const snap = g.snapshot(['a', 'b']);
  assert.equal(snap.engine, 'multiway-cash-5.20-v1'); assert.equal(snap.writer, '3.7'); assert.deepEqual(JSON.parse(JSON.stringify(snap.cfg.cash)), cfg.cash);
  assert.equal(E.checkpointPayload(game('hu-river'), { iterations: 0 }).engine, 'multiway-2.4');
  assert.equal(E.checkpointPayload({ ...game('hu-river'), riverStrata: true }, { iterations: 0 }).engine, 'multiway-2.8');
  assert.equal(E.checkpointPayload({ ...game('hu-river'), riverStrata: true, cash: { rake: { rate: 0.1 } } }, { iterations: 0 }).engine, 'multiway-cash-5.20-v1');
  const text = await E.encodeCheckpoint(snap), restored = E.restoreCheckpoint(await E.decodeCheckpoint(text)).game;
  const ref = E.MultiwayGame(cfg); ref.iterate(50); restored.iterate(20);
  assert.ok(Buffer.from(restored.exportNative()).equals(Buffer.from(ref.exportNative())), 'a restored cash study continues to the bytes of straight training');
  const noCash = JSON.parse(JSON.stringify(snap)); delete noCash.cfg.cash;
  assert.throws(() => E.validateCheckpointMetadata(noCash), /names the cash engine \(multiway-cash-5.20-v1\) but its study has no cash rules/);
  for (const engine of ['multiway-2.3', 'multiway-2.4', 'multiway-2.8']) {
    const p = JSON.parse(JSON.stringify(snap)); p.engine = engine;
    assert.throws(() => E.validateCheckpointMetadata(p), /has cash rules \(rake or straddle\) but names the engine/);
  }
  const plain = E.MultiwayGame(game('hu-river')); plain.iterate(5);
  assert.equal(plain.snapshot().engine, 'multiway-2.4'); assert.doesNotThrow(() => E.validateCheckpointMetadata(JSON.parse(JSON.stringify(plain.snapshot()))));
});
test('EMCP36 archives of a cash study (tables1 and native codecs) restore and continue', async () => {
  const cfg = game('hu-river', { cash: { rake: { rate: 0.05, cap: 1 } } });
  for (const native of [false, true]) {
    const g = E.MultiwayGame(cfg); g.iterate(30); if (native) g.importNative(g.exportNative());
    const st = g.archiveState(['x']); assert.equal(st.meta.engine, 'multiway-cash-5.20-v1');
    const back = (await E.loadStudyFile((await E.archiveBlob(st)).blob)).game;
    const ref = E.MultiwayGame(cfg); ref.iterate(40); back.iterate(10);
    assert.ok(Buffer.from(back.exportNative()).equals(Buffer.from(ref.exportNative())), native ? 'native codec' : 'tables1 codec');
  }
});
test('the 5.19 page refuses the cash JSON checkpoint and both EMCP36 codecs (child process)', { skip: oldSkip }, async () => {
  const cfg = game('hu-river', { cash: { rake: { rate: 0.05, cap: 1 } } }), g = E.MultiwayGame(cfg); g.iterate(30);
  const json = path.join(tmp, 'cash.emstudy'); fs.writeFileSync(json, await E.encodeCheckpoint(g.snapshot()));
  const tables = path.join(tmp, 'tables.emcp'); fs.writeFileSync(tables, Buffer.from(await (await E.archiveBlob(g.archiveState())).blob.arrayBuffer()));
  const n = E.MultiwayGame(cfg); n.iterate(30); n.importNative(n.exportNative());
  const nat = path.join(tmp, 'native.emcp'); fs.writeFileSync(nat, Buffer.from(await (await E.archiveBlob(n.archiveState())).blob.arrayBuffer()));
  const code = "const w=process.argv[1];for(const l of ['lib_cards','lib_eval','lib_pots','lib_icm','lib_information','lib_checkpoint','lib_archive','lib_eqdata','lib_pushfold','lib_fgs','lib_tour515','lib_runouts','lib_wide','lib_river'])require(w+'/'+l+'.js');" +
    "const fs=require('fs');(async()=>{const out=[];for(const f of process.argv.slice(2)){try{await EM.loadStudyFile(new Blob([fs.readFileSync(f)]));out.push('accepted');}catch(e){out.push(e.message);}}process.stdout.write(JSON.stringify(out));})()";
  const got = childJSON(code, [OLD, json, tables, nat]);
  for (const m of got) assert.match(m, /^This checkpoint was written by an incompatible EightMax engine \(multiway-cash-5\.20-v1/);
});

// ---------------------------------------------------------------- game identity
test('gameHash of every fixture spec equals the 5.19 value; cash specs append cash and baseProtocol', { skip: oldSkip }, async () => {
  const dir = path.join(__dirname, '../studies'), specs = [], games = [];
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.emfix.json')).sort()) for (const v of JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).variants) { specs.push(v.nativeSpec); games.push(v.game); }
  assert.ok(specs.length >= 26);
  const file = path.join(tmp, 'specs.json'); fs.writeFileSync(file, JSON.stringify(specs));
  const old = childJSON("require(process.argv[1]+'/lib_dashboard.js');(async()=>{const s=JSON.parse(require('fs').readFileSync(process.argv[2],'utf8'));const o=[];for(const x of s)o.push(await EM.analytics.gameHash(x));process.stdout.write(JSON.stringify(o));})()", [OLD, file]);
  const A = E.analytics, now = []; for (const s of specs) now.push(await A.gameHash(s));
  assert.deepEqual(now, old);
  // the same spec rebuilt from the fixture's game by this source's page code also keeps its 5.19 gameHash
  for (let i = 0; i < games.length; i++) {
    const s = E.MultiwayGame(games[i]).nativeSpec();
    assert.equal(A.cashIdentity(s), ''); assert.equal(await A.gameHash(s), old[i], 'fixture spec ' + i + ' rebuilt');
  }
  const plain = E.MultiwayGame(game('hu-river')).nativeSpec(), r5 = E.MultiwayGame(game('hu-river', { cash: { rake: { rate: 0.05 } } })).nativeSpec(), r10 = E.MultiwayGame(game('hu-river', { cash: { rake: { rate: 0.1 } } })).nativeSpec();
  assert.equal(A.cashIdentity(r5), 'cash={"model":"cash-5.20-v1","rake":{"rate":0.050000000000000003}};baseProtocol=4;');
  // the cash identity is appended only when the cash key is an object (the rule of native cashIdentity)
  for (const c of [null, [], 'x', 1]) {
    const s = { ...plain, cash: c }; assert.equal(A.cashIdentity(s), ''); assert.equal(await A.gameHash(s), await A.gameHash(plain));
    assert.deepEqual(A.compatibility(plain, s).differing, []); assert.equal(A.utilityOf(s), 'chip');
  }
  assert.notEqual(await A.gameHash(r5), await A.gameHash(r10)); assert.notEqual(await A.gameHash(r5), await A.gameHash(plain));
  assert.deepEqual(A.compatibility(r5, r10).differing, ['cash']);
  assert.deepEqual(A.compatibility(plain, r5).differing, ['protocol', 'cash', 'baseProtocol']);
  assert.deepEqual(A.compatibility(plain, E.MultiwayGame(game('hu-river')).nativeSpec()).differing, []);
  assert.equal(A.utilityOf(r5), 'chip after rake (cash-5.20-v1)'); assert.equal(A.utilityOf(plain), 'chip');
  assert.equal(A.utilityOf(E.MultiwayGame(pf(4, { cash: { straddle } })).nativeSpec()), 'chip');
});

// ---------------------------------------------------------------- exports and readers
test('exports of cash studies: EMMC4, EMMC1, EMMC3, EMMCG with payoffModel and payoffKey; plain exports unchanged', () => {
  const cases = [[game('hu-river'), 'EMMW4', 'EMMC4'], [game('hu-river', { traversal: 'full' }), 'EMMW1', 'EMMC1'], [pf3full, 'EMMW3', 'EMMC3'],
    [game('flop6', { abstraction: 'compact', traversal: 'full' }), 'EMMWG', 'EMMCG'], [pf(4), 'EMMW4', 'EMMC4']];
  for (const [cfg, plainMagic, cashMagic] of cases) {
    const cash = cfg.preflop ? { straddle, rake: { rate: 0.05, cap: 1 } } : { rake: { rate: 0.05, cap: 1 } };
    const p = E.MultiwayGame(cfg); p.iterate(10); const pb = p.exportNative();
    assert.equal(magic(pb), plainMagic); assert.ok(!/payoff/.test(headerText(pb)));
    const g = E.MultiwayGame({ ...cfg, cash }); g.iterate(10); const b = g.exportNative(), h = header(b), spec = g.nativeSpec();
    assert.equal(magic(b), cashMagic, cashMagic); assert.deepEqual(Array.from(b.subarray(5, 8)), [0, 0, 0]);
    assert.equal(h.protocol, 1); assert.equal(h.payoffModel, 'cash-5.20-v1'); assert.equal(h.payoffKey, E.cashKey(spec.cash)); assert.equal(h.studyId, spec.studyId);
    assert.ok(headerText(b).includes('"studyId":"' + spec.studyId + '","payoffModel":"cash-5.20-v1","payoffKey":"' + h.payoffKey + '","iterations"'));
    if (plainMagic === 'EMMW4') assert.equal(h.specProtocol, 4);
    // the readers: the magic first, then the cash test
    const again = E.MultiwayGame({ ...cfg, cash }); assert.equal(again.importNative(b).iterations, 10);
    assert.ok(Buffer.from(again.exportNative()).equals(Buffer.from(b)));
    assert.throws(() => E.MultiwayGame(cfg).importNative(b), /^Error: State has cash rules \(rake or straddle\) and this study has none$/);
    assert.throws(() => E.MultiwayGame({ ...cfg, cash }).importNative(pb), /^Error: This cash study needs a state trained with its cash rules$/);
    assert.throws(() => E.MultiwayGame({ ...cfg, cash: { ...cash, rake: { rate: 0.1 } } }).importNative(b), /^Error: State belongs to a study with different cash rules \(rake or straddle\)$/);
  }
});
test('readers: a cash header with a missing or wrong payoffModel, and a plain header that names cash-5.20-v1, are refused', () => {
  const rewrite = (u8, f) => { const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), hl = dv.getUint32(8, true), h = JSON.parse(Buffer.from(u8.subarray(12, 12 + hl)).toString());
    const nh = Buffer.from(JSON.stringify(f(h))), out = Buffer.alloc(u8.length - hl + nh.length); Buffer.from(u8.subarray(0, 8)).copy(out); out.writeUInt32LE(nh.length, 8); nh.copy(out, 12); Buffer.from(u8.subarray(12 + hl)).copy(out, 12 + nh.length); return new Uint8Array(out); };
  for (const cfg of [game('hu-river'), game('hu-river', { traversal: 'full' })]) {
    const cash = { rake: { rate: 0.05, cap: 1 } }, g = E.MultiwayGame({ ...cfg, cash }); g.iterate(5); const b = g.exportNative();
    for (const f of [h => { delete h.payoffModel; return h; }, h => ({ ...h, payoffModel: 'tour-5.15-v1' }), h => ({ ...h, payoffKey: '0000000000000000' }), h => { delete h.payoffKey; return h; }])
      assert.throws(() => E.MultiwayGame({ ...cfg, cash }).importNative(rewrite(b, f)), /different cash rules/);
    const p = E.MultiwayGame(cfg); p.iterate(5);
    assert.throws(() => E.MultiwayGame(cfg).importNative(rewrite(p.exportNative(), h => ({ ...h, payoffModel: 'cash-5.20-v1', payoffKey: E.cashKey(cash) }))), /different cash rules/);
    assert.equal(E.MultiwayGame(cfg).importNative(p.exportNative()).iterations, 5);
  }
});
test('parseEMMW4 (dashboard) reads EMMC4 and reports the cash fields; other magics stay refused', () => {
  const g = E.MultiwayGame(game('hu-river', { cash: { rake: { rate: 0.05, cap: 1 } } })); g.iterate(20); const b = g.exportNative();
  const s = E.analytics.parseEMMW4(b); assert.equal(s.ok, true); assert.deepEqual(s.cash, { payoffModel: 'cash-5.20-v1', payoffKey: E.cashKey(g.nativeSpec().cash) });
  const p = E.MultiwayGame(game('hu-river')); p.iterate(20); const ps = E.analytics.parseEMMW4(p.exportNative());
  assert.equal(ps.ok, true); assert.ok(!('cash' in ps)); assert.equal(ps.rows.length, s.rows.length);
  const bad = Uint8Array.from(b); bad[3] = 88; assert.equal(E.analytics.parseEMMW4(bad).ok, false);
  const one = E.MultiwayGame(game('hu-river', { traversal: 'full', cash: { rake: { rate: 0.1 } } })); one.iterate(3); assert.equal(E.analytics.parseEMMW4(one.exportNative()).ok, false);
});
test('multiway form: cash settings become cfg.cash only when on; example spots and their configurations are unchanged', () => {
  for (const [n, start] of [[3, 'Flop'], [6, 'River'], [4, 'Preflop'], [8, 'Shove / call'], [2, 'Turn']]) {
    const spot = E.multiwayExample(n, start, 8);
    assert.ok(!('cash' in spot)); assert.ok(!('cash' in E.multiwaySpotConfig(spot)));
  }
  const spot = { ...E.multiwayExample(4, 'Preflop', 8), cash: { rake: '5', cap: '3', straddle: true } };
  assert.deepEqual(E.multiwaySpotConfig(spot).cash, { rake: { rate: 0.05, cap: 3 }, straddle });
  assert.deepEqual(E.multiwaySpotConfig({ ...spot, cash: { rake: '4.5', cap: '', straddle: false } }).cash, { rake: { rate: 0.045 } });
  assert.ok(!('cash' in E.multiwaySpotConfig({ ...spot, cash: { rake: '', cap: '', straddle: false } })));
  assert.deepEqual(E.multiwaySpotConfig({ ...E.multiwayExample(3, 'Flop', 8), cash: { rake: '5', cap: '', straddle: true } }).cash, { rake: { rate: 0.05 } });
  // the straddle box exists in preflop (linked) studies of three or more seats only; elsewhere a stale tick is ignored
  assert.deepEqual(E.multiwaySpotConfig({ ...E.multiwayExample(2, 'Preflop', 8), cash: { rake: '5', cap: '', straddle: true } }).cash, { rake: { rate: 0.05 } });
  assert.ok(!('cash' in E.multiwaySpotConfig({ ...E.multiwayExample(4, 'Shove / call', 8), cash: { rake: '', cap: '', straddle: true } })));
  assert.deepEqual(E.multiwaySpotConfig({ ...E.multiwayExample(3, 'Preflop', 8), cash: { rake: '', cap: '', straddle: true } }).cash, { straddle });
});

// ---------------------------------------------------------------- the desktop host (checkpoint verifier)
const hostSkip = process.env.EM_TEST_HOST && fs.existsSync(process.env.EM_TEST_HOST) ? false : 'EM_TEST_HOST (the Linux eightmax host of this source) is not set';
test('desktop host: a cash study saved as a JSON checkpoint and as an EMCP36 tables archive is verified, restored and continues', { skip: hostSkip, timeout: 120000 }, async t => {
  const { withHost, home } = require('./checkpoint_host');
  await withHost(home(t), {}, async (api, url) => {
    for (const cash of [{ rake: { rate: 0.05, cap: 1 } }, { straddle, rake: { rate: 0.05, cap: 3 } }]) {
      const cfg = cash.straddle ? pf(4, { stacks: [30, 30, 30, 30], ranges: Array(4).fill('AA,KK,QQ,AKs,JTs,76s'), cash }) : game('hu-river', { cash }), g = E.MultiwayGame(cfg); g.iterate(20);
      const write = body => fetch(url + '/api/checkpoint/write', { method: 'POST', headers: { 'X-EightMax': '1' }, body });
      const r1 = await write(await E.encodeCheckpoint(g.snapshot(['a', 'b']))); assert.equal(r1.status, 200, await r1.text());
      const r2 = await write((await E.archiveBlob(g.archiveState(['a', 'b']))).blob); assert.equal(r2.status, 200, await r2.text());
      const loaded = (await E.readArchive((await api('checkpoint/latest')).body)).game;
      const ref = E.MultiwayGame(cfg); ref.iterate(30); loaded.iterate(10);
      assert.ok(Buffer.from(loaded.exportNative()).equals(Buffer.from(ref.exportNative())));
    }
  });
});

test('desktop host: a cash study as an EMCP36 native-codec archive (EMMC4 bytes, verified through the native engine) restores and continues', { skip: hostSkip, timeout: 120000 }, async t => {
  const { withHost, home } = require('./checkpoint_host');
  await withHost(home(t), {}, async (api, url) => {
    for (const cash of [{ rake: { rate: 0.05, cap: 1 } }, { straddle, rake: { rate: 0.05, cap: 3 } }]) {
      const cfg = cash.straddle ? pf(4, { stacks: [30, 30, 30, 30], ranges: Array(4).fill('AA,KK,QQ,AKs,JTs,76s'), cash }) : game('hu-river', { cash }), g = E.MultiwayGame(cfg); g.iterate(20);
      g.importNative(g.exportNative());
      const r = await fetch(url + '/api/checkpoint/write', { method: 'POST', headers: { 'X-EightMax': '1' }, body: (await E.archiveBlob(g.archiveState(['a', 'b']))).blob }), body = await r.text();
      // the host's native engine checks the state against the protocol-5 spec: a 5.19 engine refuses protocol 5
      if (r.status !== 200 && /Unsupported native protocol version/.test(body)) { t.skip('the host\'s native engine refuses protocol 5 (' + body.slice(0, 100) + '): this check needs the 5.20 native engine (integration)'); return; }
      assert.equal(r.status, 200, body);
      const loaded = (await E.readArchive((await api('checkpoint/latest')).body)).game;
      const ref = E.MultiwayGame(cfg); ref.iterate(30); loaded.iterate(10);
      assert.ok(Buffer.from(loaded.exportNative()).equals(Buffer.from(ref.exportNative())));
    }
  });
});

// ---------------------------------------------------------------- JavaScript against native (needs the 5.20 native engine)
const { cli: nativeCli } = require('./native_build');
const built = nativeCli(), cli = built.cli;
let seq = 0;
function runNative(spec, iterations, threads, { memoryMiB = 1024, from = null } = {}) {
  const f = path.join(tmp, 's' + (++seq)), specFile = f + '.json', out = f + '.state';
  fs.writeFileSync(specFile, JSON.stringify(spec));
  const args = [specFile, String(iterations), String(threads), out, String(memoryMiB)];
  if (from) { fs.writeFileSync(f + '.in', from); args.push(f + '.in'); }
  let info;
  try { info = JSON.parse(cp.execFileSync(cli, args, { stdio: ['ignore', 'pipe', 'pipe'] }).toString()); }
  catch (e) { throw Error(String(e.stderr || e.stdout || e.message).trim() || e.message); }
  return { info, state: new Uint8Array(fs.readFileSync(out)) };
}
// the probe skips the native checks only while the engine refuses protocol 5; any other failure fails each of them
let probeError = null;
const nativeSkip = (() => {
  if (!cli) return 'no native mwcli (' + built.why + ')';
  try { runNative(E.MultiwayGame(game('hu-river', { cash: { rake: { rate: 0.05, cap: 1 } } })).nativeSpec(), 1, 1); return false; }
  catch (e) {
    if (/Unsupported native protocol version/.test(e.message)) return 'the native engine ' + cli + ' refuses protocol 5 (' + e.message.split('\n')[0].slice(0, 120) + '): these checks need the 5.20 native engine (integration)';
    probeError = e; return false;
  }
})();
const probed = () => { if (probeError) throw Error('the native probe (a raked heads-up spec, 1 iteration) failed with ' + cli + ': ' + probeError.message); };
// rows keyed by (state path or node, hand, cards / group key) for EMMx4, EMMx1/3 and EMMxG; all-zero rows ignored
function rows(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), hl = dv.getUint32(8, true), m = new Map(), kindByte = String.fromCharCode(u8[4]), head = header(u8);
  let p = 12 + hl;
  if (kindByte === '4') {
    const sc = dv.getUint32(p, true); p += 4; const paths = [];
    for (let i = 0; i < sc; i++) { const par = dv.getUint32(p, true), slot = u8[p + 4]; paths.push(i ? paths[par] + (slot === 7 ? 'c' : slot) : 'r'); p += 9; }
    const c = dv.getUint32(p, true); p += 4;
    for (let i = 0; i < c; i++) {
      const st = dv.getUint32(p, true);
      if (head.rowKeys) { const len = dv.getUint16(p + 4, true), key = Buffer.from(u8.subarray(p + 6, p + 6 + len)).toString(), k = u8[p + 6 + len], v = Buffer.from(u8.subarray(p + 7 + len, p + 7 + len + 16 * k)); if (v.some(x => x)) m.set(paths[st] + '|' + key, v.toString('hex')); p += 7 + len + 16 * k + (head.rowSync ? 4 : 0); continue; }
      const k = u8[p + 11], v = Buffer.from(u8.subarray(p + 12, p + 12 + 16 * k)); if (v.some(x => x)) m.set(paths[st] + '|' + Buffer.from(u8.subarray(p + 4, p + 11)).toString('hex'), v.toString('hex')); p += 12 + 16 * k + (head.rowSync ? 4 : 0);
    }
    return m;
  }
  const c = dv.getUint32(p, true); p += 4;
  for (let i = 0; i < c; i++) {
    if (kindByte === 'G') { const len = dv.getUint16(p + 4, true), key = dv.getUint32(p, true) + '|' + Buffer.from(u8.subarray(p + 6, p + 6 + len)).toString(), k = u8[p + 6 + len], v = Buffer.from(u8.subarray(p + 7 + len, p + 7 + len + 16 * k)); if (v.some(x => x)) m.set(key, v.toString('hex')); p += 7 + len + 16 * k; continue; }
    const pre = kindByte === '3', size = pre ? 12 : 9, k = u8[p + 8], key = Buffer.from(u8.subarray(p, p + 8)).toString('hex') + (pre ? Buffer.from(u8.subarray(p + 9, p + 12)).toString('hex') : '');
    const v = Buffer.from(u8.subarray(p + size, p + size + 16 * k)); if (v.some(x => x)) m.set(key, v.toString('hex')); p += size + 16 * k;
  }
  return m;
}
function sameRows(a, b) { const x = rows(a), y = rows(b); assert.ok(x.size > 0, 'no rows'); assert.equal(x.size, y.size, 'row count'); for (const [k, v] of x) assert.equal(y.get(k), v, 'row ' + k); }
const BIT = [
  ['raked protocol 1: heads-up river, 25% capped at 5 bb', game('hu-river', { traversal: 'full', cash: { rake: { rate: 0.25, cap: 5 } } }), 400, 1, 'EMMC1'],
  ['raked protocol 1: three seats, side pots, 10% capped at 2 bb, batches of 4', game('river3-chip', { traversal: 'full', batchDeals: 4, cash: { rake: { rate: 0.1, cap: 2 } } }), 120, 4, 'EMMC1'],
  ['raked protocol 1, compact groups: six-seat flop, 5% capped at 2 bb', game('flop6', { abstraction: 'compact', traversal: 'full', cash: { rake: { rate: 0.05, cap: 2 } } }), 60, 2, 'EMMCG'],
  ['raked protocol 3: preflop three seats, no limps, 25% capped at 3 bb', { ...pf3full, cash: { rake: { rate: 0.25, cap: 3 } } }, 300, 1, 'EMMC3'],
  ['straddled protocol 3: preflop three seats', { ...pf3full, stacks: [20, 20, 20], preflop: { ...pf3full.preflop, limps: true }, streets: { flop: { bets: 'a', raises: '', maxBets: 1 }, turn: none, river: none }, cash: { straddle } }, 200, 2, 'EMMC3'],
  ['straddled and raked protocol 3: preflop three seats, no limps', { ...pf3full, cash: { straddle, rake: { rate: 0.05, cap: 1 } } }, 300, 1, 'EMMC3'],
  ['raked protocol 4: heads-up river, 5% capped at 1 bb', game('hu-river', { cash: { rake: { rate: 0.05, cap: 1 } } }), 300, 1, 'EMMC4'],
  ['raked protocol 4: three seats, side pots, 10% capped at 2 bb, frozen batches of 4, per-deal streams', game('river3-chip', { batchDeals: 4, actionStreams: 'deal', cash: { rake: { rate: 0.1, cap: 2 } } }), 100, 4, 'EMMC4'],
  ['raked protocol 4: six-seat flop, earlier and folded wagers, 5% no cap', game('flop6', { cash: { rake: { rate: 0.05 } } }), 60, 2, 'EMMC4'],
  ['straddled protocol 4: four seats preflop to river', pf(4, { stacks: [40, 30, 50, 40], ranges: ['AA,KK,QQ,AKs,AKo,JTs,76s,A5s', 'KK,QQ,JJ,AQs,KQs,T9s,98s,A4s', 'AA,JJ,TT,AJs,KJs,QJs,87s,65s', 'QQ,TT,99,AKo,AQo,KQo,54s,A2s'], preflop: { mode: 'linked', opens: '5,a', raises: 'a', maxBets: 2, limps: true }, cash: { straddle } }), 60, 1, 'EMMC4'],
  ['straddled and raked protocol 4: four seats, no limps, 5% capped at 3 bb, classic ante', pf(4, { anteType: 'classic', preflop: { mode: 'linked', opens: '5,a', raises: '3x,a', maxBets: 3, limps: false }, cash: { straddle, rake: { rate: 0.05, cap: 3 } } }), 40, 2, 'EMMC4'],
  ['straddled and raked protocol 4: three seats (button straddle), 5% capped at 1 bb', pf(3, { stacks: [30, 25, 40], preflop: { mode: 'linked', opens: '5,a', raises: 'a', maxBets: 2, limps: true }, cash: { straddle, rake: { rate: 0.05, cap: 1 } } }), 60, 1, 'EMMC4']];
for (const [name, cfg, its, threads, m] of BIT) {
  test('JavaScript and native engines agree bit for bit: ' + name, { skip: nativeSkip, timeout: 240000 }, () => {
    probed();
    const js = E.MultiwayGame(cfg), nat = E.MultiwayGame(cfg), spec = nat.nativeSpec();
    assert.equal(spec.protocol, 5);
    const { info, state } = runNative(spec, its, threads);
    assert.equal(magic(state), m); const h = header(state);
    assert.equal(h.payoffModel, 'cash-5.20-v1'); assert.equal(h.payoffKey, E.cashKey(spec.cash));
    js.iterate(its); sameRows(js.exportNative(), state);
    assert.equal(info.trainingDeals, js.trainingDeals);
    nat.importNative(state); sameRows(js.exportNative(), nat.exportNative());
    const strip = x => { const { infos, strategyMiB, memoryBudgetMiB, ...rest } = x; return rest; };
    assert.deepEqual(strip(nat.metrics(128)), strip(js.metrics(128)));
    // the other direction: JavaScript half way, native continues, JavaScript reads it back
    const ref = E.MultiwayGame(cfg); ref.iterate(2 * its);
    const a = E.MultiwayGame(cfg); a.iterate(its);
    const b = runNative(spec, its, threads, { from: a.exportNative() }), back = E.MultiwayGame(cfg); back.importNative(b.state);
    sameRows(ref.exportNative(), back.exportNative());
    assert.equal(back.iterations, ref.iterations);
  });
}
test('native refusals of the posted blinds, and both cash readers, with the design messages', { skip: nativeSkip, timeout: 120000 }, () => {
  probed();
  const s = E.MultiwayGame(pf(4, { cash: { straddle } })).nativeSpec();
  assert.throws(() => runNative({ ...s, rules: { ...s.rules, posted: [0, 0, 0.5, 1] } }, 1, 1), /posted blinds do not match the straddle/);
  const r = E.MultiwayGame(pf(4, { cash: { rake: { rate: 0.05 } } })).nativeSpec();
  assert.throws(() => runNative({ ...r, rules: { ...r.rules, posted: [2, 0, 0.5, 1] } }, 1, 1), /posted blinds do not match the straddle/);
  const cfg = game('hu-river'), cash = { rake: { rate: 0.05, cap: 1 } };
  const raked = E.MultiwayGame({ ...cfg, cash }), plain = E.MultiwayGame(cfg);
  const rs = runNative(raked.nativeSpec(), 20, 1).state, ps = runNative(plain.nativeSpec(), 20, 1).state;
  assert.throws(() => runNative(plain.nativeSpec(), 1, 1, { from: rs }), /State has cash rules \(rake or straddle\) and this study has none/);
  assert.throws(() => runNative(raked.nativeSpec(), 1, 1, { from: ps }), /This cash study needs a state trained with its cash rules/);
  assert.throws(() => runNative(E.MultiwayGame({ ...cfg, cash: { rake: { rate: 0.1 } } }).nativeSpec(), 1, 1, { from: rs }), /different cash rules/);
  const { protocol, baseProtocol, ...rest } = raked.nativeSpec();
  assert.throws(() => runNative({ protocol: 4, ...rest }, 1, 1), /cash rules need protocol 5/);
});
