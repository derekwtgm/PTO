// EightMax 5.37 package S2 (m66-design 3.1 items 1 and 2): --ev sample cap and the policy "averageThenCurrent".
//   --capabilities: features.evPolicies lists averageThenCurrent, features.evMaxSamples is the engine constant (64,000,000)
//   samples: 2,000,001..64,000,000 are accepted (5.36: refused above 2,000,000); 64,000,001 is refused; a run above the old cap
//            completes and gives the same bits on 1 and 2 threads (blocks are merged in block order as they finish)
//   averageThenCurrent on a trained river game (ladder, 1,000 deals) at a node where rows without an average are reached:
//     - the shares: averageShare + currentShare + fallbackShare = 1 per action; coverage maxActionCurrentShare / currentLookups
//     - an independent evaluator here (tree from --node, showdowns from its own 7-card ranker, policy tables from --node)
//       reproduces the engine's exact EVs under average and under averageThenCurrent (|d| <= 1e-9)
//     - where an action's currentShare is 0 its EV bits equal the average policy's
//     - sampled (futureActions sample) agrees with exact within 5 standard errors; 1 and 2 threads give the same bits
//     - the requests 5.36 accepted (policy average/current) print no new field; averageLookups = storedLookups - currentLookups
//   averageThenCurrent on the seed-2 ladder (S2 review finding 2): an existing row whose regrets are all <= 0 is played as its
//     uniform current strategy, never the fallback; checked with fallback foldCheck and uniform against the independent evaluator
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process');
const src = path.join(__dirname, '..'), root = path.join(src, '..'), native = path.join(src, 'native');
const { cli } = require('./native_build.js');
const C = cli(), skip = !C.cli && C.why;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'em537ev-'));
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
function run(args) { return cp.spawnSync(C.cli, args, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 600000 }); }
function ok(args) { const r = run(args); assert.equal(r.status, 0, (r.stderr || '') + (r.stdout || '').slice(-2000)); return r.stdout; }
let qn = 0;
function query(verb, spec, state, req) { const f = path.join(tmp, 'q' + (qn++) + '.json'); fs.writeFileSync(f, JSON.stringify(req)); return run([verb, spec, state, f]); }
const q = (verb, spec, state, req) => { const r = query(verb, spec, state, req); assert.equal(r.status, 0, verb + ' ' + JSON.stringify(req) + ': ' + r.stderr + r.stdout.slice(0, 500)); return JSON.parse(r.stdout); };

// ---- games (protocol 4 river specs, as validation/5.37/S2/offpath-ev-537.cjs builds them)
const RANKS = '23456789TJQKA', SUITS = 'cdhs', card = (s) => RANKS.indexOf(s[0]) * 4 + SUITS.indexOf(s[1]);
const comboId = (a, b) => { if (a > b) [a, b] = [b, a]; let s = 0; for (let i = 0; i < a; i++) s += 51 - i; return s + (b - a - 1); };
const mix = (s) => ((((Math.imul(s >>> 0, 2654435761) ^ 0x9e3779b9) >>> 0) | 1) >>> 0);   // the Workbench 6.5 seed rule (actionSeed)
function riverSpec(board, pot, stack, sizes, hands, seed) {
  const h = hands.map((l) => l.map((s) => { const a = card(s.slice(0, 2)), b = card(s.slice(2, 4)); const [x, y] = a < b ? [a, b] : [b, a]; return [comboId(x, y), x, y, 1]; }).sort((p, r) => p[0] - r[0]));
  return { protocol: 4, algorithm: 'external', engine: 'EightMax multiway', n: 2, board: board.map(card), anteOf: [0, 0], device: 'cpu', gpuMiB: 512, hands: h,
    rules: { stacks: [stack, stack], prior: [0, 0], folded: [], common: pot, pot0: pot, ownAnte: [0, 0], posted: [0, 0], open: [true, true], pre: false, shove: false, noLimp: false, sizes: { 5: sizes } },
    batchDeals: 1, weighting: 'linear', regretMatching: 'standard', actionStreams: 'shared', actionSeed: mix(seed), state: { rng: seed, actionRng: mix(seed), iterations: 0, trainingDeals: 0, stateVisits: 0 }, abstraction: 'exact' };
}
const LADDER = riverSpec(['Ac', 'Kd', '7h', '4s', '2c'], 10, 30, { cap: 2, bets: [[2, 0.5], [2, 1]], raises: [[2, 1], [0, 0]] },
  [['AdAh', 'KcKh', 'QcQd', '9c9d', '5c5d', '3c3d'], ['7c7d', '4c4d', 'JcJd', 'TcTd', '8c8d', '6c6d']], 1);
// seed 2 of the same game: at 1,000 deals the node after seat 0 checks reaches rows with no average whose regrets are all <= 0
const LADDER2 = riverSpec(['Ac', 'Kd', '7h', '4s', '2c'], 10, 30, { cap: 2, bets: [[2, 0.5], [2, 1]], raises: [[2, 1], [0, 0]] },
  [['AdAh', 'KcKh', 'QcQd', '9c9d', '5c5d', '3c3d'], ['7c7d', '4c4d', 'JcJd', 'TcTd', '8c8d', '6c6d']], 2);
function trained(name, spec, deals) {
  const sf = path.join(tmp, name + '.spec.json'), st = path.join(tmp, name + '.state');
  if (!fs.existsSync(st)) { fs.writeFileSync(sf, JSON.stringify(spec)); ok([sf, String(deals), '1', st, '64']); }
  return { sf, st };
}

// ---- an independent evaluator: 7-card ranker, payoffs from the committed chips --node reports
function rank5(cs) {
  const r = cs.map((c) => c >> 2).sort((a, b) => b - a), flush = cs.every((c) => (c & 3) === (cs[0] & 3)), u = [...new Set(r)];
  let st = -1; if (u.length === 5 && r[0] - r[4] === 4) st = r[0]; if (u.length === 5 && r[0] === 12 && r[1] === 3 && r[4] === 0) st = 3;
  const g = u.map((x) => [r.filter((y) => y === x).length, x]).sort((a, b) => b[0] - a[0] || b[1] - a[1]), sh = g.map((x) => x[0]).join('');
  const cat = st >= 0 && flush ? 8 : sh === '41' ? 7 : sh === '32' ? 6 : flush ? 5 : st >= 0 ? 4 : sh === '311' ? 3 : sh === '221' ? 2 : sh === '2111' ? 1 : 0;
  return [cat].concat(cat === 8 || cat === 4 ? [st] : g.map((x) => x[1]));
}
const cmp = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; };
const best7 = (cs) => { let b = null; for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) { const t = rank5(cs.filter((x, k) => k !== i && k !== j)); if (!b || cmp(t, b) > 0) b = t; } return b; };
function model(spec, sf, st) {
  const walk = (p) => {
    const o = q('--node', sf, st, { path: p });
    const n = { kind: 'd', key: p.join('.'), path: p, actor: o.node.actor, committed: o.node.committed, k: o.actions.length, kids: [] };
    const tab = q('--node', sf, st, { path: p, rangeSeat: o.node.actor }).hands.items;
    n.pol = tab.map((it) => ({ average: it.average, current: it.row ? it.current : null }));
    o.actions.forEach((a, i) => {
      if (a.leadsTo === 'decision') n.kids.push(walk(p.concat([i])));
      else { const c = n.committed.slice(), fold = a.name === 'Fold'; if (!fold) c[n.actor] = a.to; n.kids.push({ kind: 't', fold, folder: fold ? n.actor : -1, c }); }
    });
    return n;
  };
  const P = spec.rules.pot0, val = spec.hands.map((l) => l.map(([, a, b]) => best7(spec.board.concat([a, b]))));
  const u0 = (t, i, j) => { if (t.fold) return t.folder === 0 ? -t.c[0] : P + t.c[1]; const d = cmp(val[0][i], val[1][j]); return d > 0 ? P + t.c[1] : d < 0 ? -t.c[0] : (P + t.c[0] + t.c[1]) / 2 - t.c[0]; };
  return { root: walk([]), P, u0, hands: spec.hands };
}
const uni = (k) => new Array(k).fill(1 / k);
const slot0 = (k) => { const p = new Array(k).fill(0); p[0] = 1; return p; };   // fallback foldCheck: fold facing a bet, else check (slot 0 both)
const POL = { average: (n, h) => n.pol[h].average || uni(n.k), averageThenCurrent: (n, h) => n.pol[h].average || n.pol[h].current || uni(n.k),
  averageThenCurrentFoldCheck: (n, h) => n.pol[h].average || n.pol[h].current || slot0(n.k), averageFoldCheck: (n, h) => n.pol[h].average || slot0(n.k) };
function exactEv(G, X, h, a, pol) {
  const hero = X.actor, opp = 1 - hero, H = G.hands[hero][h], clash = (g) => g[1] === H[1] || g[1] === H[2] || g[2] === H[1] || g[2] === H[2];
  const post = []; G.hands[opp].forEach((g, o) => { if (clash(g)) return; let x = g[3], n = G.root; for (const s of X.path) { if (n.actor === opp) x *= pol(n, o)[s]; n = n.kids[s]; } if (x > 0) post.push([o, x]); });
  const val = (n, o) => (n.kind === 't' ? (hero === 0 ? G.u0(n, h, o) : G.P - G.u0(n, o, h)) : n.kids.reduce((v, ch, b) => { const p = pol(n, n.actor === hero ? h : o)[b]; return p > 0 ? v + p * val(ch, o) : v; }, 0));
  let W = 0, V = 0; for (const [o, x] of post) { W += x; V += x * val(X.kids[a], o); }
  return V / W;
}

test('5.37 --capabilities: evPolicies and evMaxSamples (the engine constant)', { skip }, () => {
  const c = JSON.parse(ok(['--capabilities']));
  assert.deepEqual(c.features.evPolicies, ['average', 'current', 'averageThenCurrent']);
  assert.equal(c.features.evMaxSamples, 64000000);
  assert.ok(['1.1.0', '1.2.0'].includes(c.apiVersion));   // MINOR: additions only (SOLVER-API-1.0.md section 6); 1.2.0 from S3 (TEST-EXPECTATION-CHANGES-5.37.md section 8)
  const ev = fs.readFileSync(path.join(native, 'action_ev.hpp'), 'utf8');
  assert.match(ev, /constexpr long long EV_MAX_SAMPLES = 64000000;/);
  assert.match(ev, /P\.samples = F\.optInt\("samples", 16, EV_MAX_SAMPLES, 20000\)/);
  assert.match(ev, /P\.minSamples = F\.optInt\("minSamples", 16, EV_MAX_SAMPLES, 100\)/);
  // --gain keeps its own limits (design: only the --ev request changes)
  assert.match(ev, /P\.samples = F\.optInt\("samples", 64, 2000000, 20000\); P\.seed/);
  const api = fs.readFileSync(path.join(root, 'SOLVER-API-1.0.md'), 'utf8'), proto = fs.readFileSync(path.join(native, 'MW-PROTOCOL.md'), 'utf8');
  for (const t of [api, proto]) { assert.match(t, /averageThenCurrent/); assert.match(t, /64,000,000/); }
});

test('5.37 --ev samples: accepted up to 64,000,000, refused above; above the 5.36 cap the bits do not depend on the thread count', { skip }, () => {
  const { sf, st } = trained('akq', JSON.parse(fs.readFileSync(path.join(__dirname, 'compat', 'specs', 'akq-river.spec.json'), 'utf8')), 100000);
  const bad = query('--ev', sf, st, { path: [], hands: [0], method: 'sampled', samples: 64000001 });
  assert.notEqual(bad.status, 0); assert.match(bad.stderr + bad.stdout, /samples must be from 16 to 64000000/);
  const pol = query('--ev', sf, st, { path: [], hands: [0], method: 'exact', policy: 'averageThenCurren' });
  assert.match(pol.stderr + pol.stdout, /policy must be one of: average, current, averageThenCurrent/);
  // the largest count is accepted (time-limited here: a partial result, not a refusal)
  const big = q('--ev', sf, st, { path: [], hands: [0, 1], method: 'sampled', samples: 64000000, minSamples: 16, timeLimitMs: 300, threads: 2 });
  assert.equal(big.samplesRequested, 64000000); assert.ok(['partial', 'completed'].includes(big.status));
  const req = { path: [], hands: [0, 1], range: true, method: 'sampled', samples: 2100000, seed: 5, timeLimitMs: 600000 };
  const a = q('--ev', sf, st, Object.assign({ threads: 1 }, req)), b = q('--ev', sf, st, Object.assign({ threads: 2 }, req));
  assert.equal(a.status, 'completed'); assert.equal(a.hands[0].samples, 2100000);
  for (const k of ['hands', 'range']) {
    const pick = (x) => [].concat(x[k]).map((h) => [h.evBits, h.stdErr, h.mixed, h.fallbackShare, h.samples]);
    assert.deepEqual(pick(a), pick(b));
  }
});

test('5.37 averageThenCurrent: shares, an independent exact evaluation, sampled agreement, and unchanged 5.36 output', { skip }, () => {
  const { sf, st } = trained('ladder', LADDER, 1000), G = model(LADDER, sf, st);
  const X = G.root.kids[0];   // seat 1 after seat 0 checks: rows below its bets have no average yet at 1,000 deals
  assert.equal(X.kind, 'd'); const hands = LADDER.hands[X.actor].map((_, i) => i);
  const avg = q('--ev', sf, st, { path: X.path, hands, method: 'exact' }), atc = q('--ev', sf, st, { path: X.path, hands, method: 'exact', policy: 'averageThenCurrent' });
  // requests 5.36 accepted: no new field
  for (const k of ['currentLookups', 'maxActionCurrentShare', 'opponentReachCurrentShare', 'policyShares']) assert.ok(!(k in avg.coverage), k);
  for (const h of avg.hands) { assert.ok(!('averageShare' in h)); assert.ok(!('currentShare' in h)); }
  assert.equal(atc.policy, 'averageThenCurrent'); assert.match(atc.policyNote, /0\/0 and undefined/);
  let maxCur = 0, maxFb = 0, anyCur = false;
  atc.hands.forEach((h, i) => {
    for (let a = 0; a < X.k; a++) {
      assert.ok(Math.abs(h.averageShare[a] + h.currentShare[a] + h.fallbackShare[a] - 1) <= 1e-12, 'shares of hand ' + i + ' action ' + a);
      maxCur = Math.max(maxCur, h.currentShare[a]); maxFb = Math.max(maxFb, h.fallbackShare[a]); anyCur ||= h.currentShare[a] > 0;
      // independent exact values
      assert.ok(Math.abs(exactEv(G, X, i, a, POL.averageThenCurrent) - h.ev[a]) <= 1e-9, 'averageThenCurrent hand ' + i + ' action ' + a);
      assert.ok(Math.abs(exactEv(G, X, i, a, POL.average) - avg.hands[i].ev[a]) <= 1e-9, 'average hand ' + i + ' action ' + a);
      if (h.currentShare[a] === 0) assert.equal(h.evBits[a], avg.hands[i].evBits[a], 'no current row below: same bits, hand ' + i + ' action ' + a);
    }
  });
  assert.ok(anyCur, 'a current-strategy row is reached at this node');
  assert.equal(atc.coverage.maxActionCurrentShare, maxCur); assert.equal(atc.coverage.maxActionFallbackShare, maxFb);
  assert.ok(atc.coverage.currentLookups > 0 && atc.coverage.storedLookups >= atc.coverage.currentLookups);
  assert.equal(atc.coverage.averageLookups, atc.coverage.storedLookups - atc.coverage.currentLookups); assert.ok(atc.coverage.averageLookups >= 0);
  assert.ok(!('averageLookups' in avg.coverage));
  assert.ok(avg.coverage.maxActionFallbackShare > 0, 'the 5.36 average policy substitutes the fallback here');
  // missing:refuse names the policy
  const rf = query('--ev', sf, st, { path: X.path, hands, method: 'exact', policy: 'averageThenCurrent', missing: 'refuse' });
  if (rf.status !== 0) assert.match(rf.stderr + rf.stdout, /no stored average or current strategy/); else assert.equal(JSON.parse(rf.stdout).coverage.fallbackLookups, 0);
  // sampled: within 5 standard errors of exact (values and current shares); 1 and 2 threads give the same bits
  const sreq = { path: X.path, hands, method: 'sampled', futureActions: 'sample', policy: 'averageThenCurrent', samples: 20000, seed: 3, timeLimitMs: 600000 };
  const s1 = q('--ev', sf, st, Object.assign({ threads: 1 }, sreq)), s2 = q('--ev', sf, st, Object.assign({ threads: 2 }, sreq));
  assert.deepEqual(s1.hands.map((h) => [h.evBits, h.currentShare, h.fallbackShare, h.averageShare]), s2.hands.map((h) => [h.evBits, h.currentShare, h.fallbackShare, h.averageShare]));
  s1.hands.forEach((h, i) => { for (let a = 0; a < X.k; a++) {
    assert.ok(Math.abs(h.ev[a] - atc.hands[i].ev[a]) <= 5 * h.stdErr[a] + 1e-9, 'sampled EV hand ' + i + ' action ' + a + ': ' + h.ev[a] + ' vs ' + atc.hands[i].ev[a] + ' se ' + h.stdErr[a]);
    const p = atc.hands[i].currentShare[a]; assert.ok(Math.abs(h.currentShare[a] - p) <= 5 * Math.sqrt(Math.max(p * (1 - p), 1e-6) / h.samples) + 1e-9, 'sampled current share hand ' + i + ' action ' + a);
    assert.ok(Math.abs(h.averageShare[a] + h.currentShare[a] + h.fallbackShare[a] - 1) <= 1e-12);
  } });
});

test('5.37 averageThenCurrent: an existing row whose regrets are all <= 0 is the current strategy (uniform), never the fallback (design m66 3.1 item 2)', { skip }, () => {
  // S2 review finding 2: the first S2 builds substituted the fallback policy at rows whose regrets are all exactly 0, which
  // changes the policy played under fallback foldCheck / callCheck. Independent evaluator: average, else the --node current
  // strategy wherever the row exists, else the fallback.
  const { sf, st } = trained('ladder2', LADDER2, 1000), G = model(LADDER2, sf, st);
  const X = G.root.kids[0]; assert.equal(X.kind, 'd'); const hands = LADDER2.hands[X.actor].map((_, i) => i);
  const uniRows = []; const walkU = (n) => { if (n.kind !== 'd') return; n.pol.forEach((r, h) => { if (!r.average && r.current && r.current.every((x) => x === 1 / n.k)) uniRows.push(n.key + ':' + h); }); n.kids.forEach(walkU); };
  walkU(X); assert.ok(uniRows.length > 0, 'a row with no average and a uniform current strategy lies below this node');
  for (const [fallback, polA, polC] of [['foldCheck', POL.averageFoldCheck, POL.averageThenCurrentFoldCheck], ['uniform', POL.average, POL.averageThenCurrent]]) {
    const avg = q('--ev', sf, st, { path: X.path, hands, method: 'exact', fallback }), atc = q('--ev', sf, st, { path: X.path, hands, method: 'exact', policy: 'averageThenCurrent', fallback });
    atc.hands.forEach((h, i) => { for (let a = 0; a < X.k; a++) {
      assert.ok(Math.abs(exactEv(G, X, i, a, polC) - h.ev[a]) <= 1e-9, fallback + ' averageThenCurrent hand ' + i + ' action ' + a + ': ' + h.ev[a] + ' vs ' + exactEv(G, X, i, a, polC));
      assert.ok(Math.abs(exactEv(G, X, i, a, polA) - avg.hands[i].ev[a]) <= 1e-9, fallback + ' average hand ' + i + ' action ' + a);
      assert.ok(Math.abs(h.averageShare[a] + h.currentShare[a] + h.fallbackShare[a] - 1) <= 1e-12);
    } });
    // every row below this node exists (the --node tables have a row for each reachable hand): no fallback under averageThenCurrent
    assert.equal(atc.coverage.fallbackLookups, 0, fallback); assert.equal(atc.coverage.maxActionFallbackShare, 0, fallback);
    assert.ok(atc.coverage.currentLookups > 0); assert.equal(atc.coverage.averageLookups, atc.coverage.storedLookups - atc.coverage.currentLookups);
    const rf = q('--ev', sf, st, { path: X.path, hands, method: 'exact', policy: 'averageThenCurrent', fallback, missing: 'refuse' });
    assert.deepEqual(rf.hands.map((h) => h.evBits), atc.hands.map((h) => h.evBits));
  }
});
