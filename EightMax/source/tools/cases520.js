// EightMax 5.20: the cases of `mwcli --selftest520 <cases dir> <work dir> [all|record]` (DESIGN-5.20 section 7).
//
//   node tools/cases520.js <out dir>
//
// Writes, from this source's JavaScript engine (the specs are what the page sends to the native engine):
//   tables.json            a copy of tests/v520-tables.json (the hand-written rule tables)
//   specs/<name>-<updates>.json
//                          protocol-5 specs of bases 1, 3 and 4, raked and straddled, small enough to train in
//                          seconds; the number of updates to train is the last "-" token of the file name. Their
//                          terminals include the cap binding, not binding, and rate x T equal to the cap.
//   specs/<name>-<updates>.case.json
//                          the sidecar of a spec: {"updates": N} and, for bases 1 and 3 (whose specs do not carry the
//                          chips of their root), "prior", "folded" and "common" of the study's rules.
//   terminals/<name>-<updates>.json   (bases 1 and 3 only: their terminals carry the JavaScript-built pots)
//                          { spec, rate, cap, terminals: [{ node, committed, live, common, preflopStart, length,
//                          raked, T, R, layers }] }: node = index into spec.nodes; committed and live include the
//                          folded earlier wagers (live false); layers = the pots of that node (after rake). The
//                          native rule recomputed from committed, live and common must give these layers.
//   refuse/<name>.json     { spec, message }: the spec must be refused with a message containing `message`.
//   cases.json             the list: per spec its base, rake, straddle, updates and terminal counts (cap binds,
//                          cap not binding, rate x T = cap, not raked), per refusal where its message comes from.
// The generator recomputes every terminal it writes with EM.potLayers / EM.rakedLayers (bits) from the committed,
// live and common it derives and fails on any mismatch. The tree's pots come from the same functions, so this is a
// consistency check of those inputs (and of the section-1 invariant), not a check of the rake rule: the independent
// recomputation of the rule is the native one of `mwcli --selftest520`.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const E = require('./loadlib'); for (const l of ['lib_runouts', 'lib_wide', 'lib_river']) require('../web/' + l);
const g48 = require('./games48.js');
const out = process.argv[2];
if (!out) { console.error('usage: node tools/cases520.js <out dir>'); process.exit(2); }
for (const d of ['specs', 'terminals', 'refuse']) fs.mkdirSync(path.join(out, d), { recursive: true });
fs.copyFileSync(path.join(__dirname, '../tests/v520-tables.json'), path.join(out, 'tables.json'));
const none = { bets: '', raises: '', maxBets: 1 };
const game = key => ({ ...g48.base, ...g48.byKey[key][2], privateSeed: 1 });
const pf4 = { preflop: { mode: 'linked', opens: '5,a', raises: 'a', maxBets: 2, limps: true }, board: '', dealt: 4, common: 0, stacks: [40, 40, 40, 40], anteType: 'none',
  ranges: ['AA,KK,QQ,AKs,AKo,JTs,76s,A5s', 'KK,QQ,JJ,AQs,KQs,T9s,98s,A4s', 'AA,JJ,TT,AJs,KJs,QJs,87s,65s', 'QQ,TT,99,AKo,AQo,KQo,54s,A2s'],
  privateMode: 'sampled', abstraction: 'exact', traversal: 'external', evaluationDeals: 128, privateSeed: 1, streets: { flop: { bets: 'a', raises: '', maxBets: 1 }, turn: none, river: none } };
const pf3 = { preflop: { mode: 'linked', opens: '2.5,a', raises: 'a', maxBets: 2, limps: false }, board: '', dealt: 3, common: 0, stacks: [10, 10, 10], anteType: 'none',
  ranges: ['random', 'random', 'random'], privateMode: 'sampled', abstraction: 'exact', traversal: 'full', evaluationDeals: 128, privateSeed: 1, streets: { flop: none, turn: none, river: none } };
const straddle = { seat: 0, amount: 2 };
// [name, cfg, updates, expected base]
const SPECS = [
  ['b4-hu-river-rake5cap1', { ...game('hu-river'), cash: { rake: { rate: 0.05, cap: 1 } } }, 2000, 4],
  ['b4-river3-rake10cap2', { ...game('river3-chip'), cash: { rake: { rate: 0.1, cap: 2 } } }, 2000, 4],
  // (named so that the heads-up river is the first raked base-4 postflop spec of specs/: the built-in checks of
  // --selftest520 derive their heads-up studies from it)
  ['b4-six-seat-flop-rake5', { ...game('flop6'), cash: { rake: { rate: 0.05 } } }, 500, 4],
  ['b4-pf4-straddle', { ...pf4, cash: { straddle } }, 300, 4],
  ['b4-pf4-straddle-nolimp-rake5cap3', { ...pf4, preflop: { ...pf4.preflop, limps: false }, cash: { straddle, rake: { rate: 0.05, cap: 3 } } }, 300, 4],
  ['b4-pf3-button-straddle-ante-rake5cap1', { ...pf4, dealt: 3, anteType: 'classic', stacks: [30, 30, 30], ranges: pf4.ranges.slice(0, 3), cash: { straddle, rake: { rate: 0.05, cap: 1 } } }, 300, 4],
  ['b1-hu-river-rake25cap5', { ...game('hu-river'), traversal: 'full', cash: { rake: { rate: 0.25, cap: 5 } } }, 1000, 1],
  ['b1-river3-rake5', { ...game('river3-chip'), traversal: 'full', cash: { rake: { rate: 0.05 } } }, 1000, 1],
  ['b1-turn4-rake10cap1', { ...game('turn4'), traversal: 'full', cash: { rake: { rate: 0.1, cap: 1 } } }, 300, 1],
  ['b1-flop6-compact-rake5cap2', { ...game('flop6'), abstraction: 'compact', traversal: 'full', cash: { rake: { rate: 0.05, cap: 2 } } }, 300, 1],
  ['b3-pf3-straddle-nolimp-rake5cap1', { ...pf3, cash: { straddle, rake: { rate: 0.05, cap: 1 } } }, 1000, 3],
  ['b3-pf3-straddle', { ...pf3, stacks: [20, 20, 20], preflop: { ...pf3.preflop, limps: true }, streets: { flop: { bets: 'a', raises: '', maxBets: 1 }, turn: none, river: none }, cash: { straddle } }, 500, 3],
  ['b3-pf3-rake25cap3', { ...pf3, preflop: { ...pf3.preflop, limps: true }, streets: { flop: { bets: 'a', raises: '', maxBets: 1 }, turn: none, river: none }, cash: { rake: { rate: 0.25, cap: 3 } } }, 500, 3],
];
const fail = m => { console.error('cases520: ' + m); process.exit(1); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const write = (file, v) => fs.writeFileSync(path.join(out, file), JSON.stringify(v));
// The terminals of a full-traversal (base 1/3) spec, in the order of spec.nodes (the depth-first order of nativeTree):
// live seats from the page's view of each terminal, chips from the node itself, the rest from the study's rules.
function terminals(cfg, spec) {
  const g = E.MultiwayGame(cfg), rules = E.MultiwayGame({ ...cfg, traversal: 'external' }).nativeSpec().rules;
  const rake = spec.cash.rake, list = [];
  const freeCards = (used, k) => { const c = []; for (let x = 0; c.length < k; x++) if (!used.includes(x)) c.push(x); return c; };
  let index = 0;
  (function visit(steps, board, length) {
    const node = spec.nodes[index], here = index++;
    if (node[0] === 0) { for (let a = 0; a < node[3].length; a++) { if (node[3][a] !== index) fail('node order differs at ' + here); visit(steps.concat(a), board, length); } return; }
    if (node[0] === 1) {
      if (node[2] !== index) fail('node order differs at ' + here);
      const cards = freeCards(board, length === 0 ? 3 : 1);
      visit(steps.concat(length === 0 ? { cards } : { card: cards[0] }), board.concat(cards), length === 0 ? 3 : length + 1);
      return;
    }
    const v = g.view(steps);
    if (v.kind !== 'terminal' || !same(v.pots, node[2].map(([amount, eligible]) => ({ amount, eligible })))) fail('terminal ' + here + ' of ' + spec.studyId + ' does not match the view');
    const n = spec.n, committed = rules.prior.map((x, p) => x + node[1][p] + (rules.pre ? rules.ownAnte[p] : 0)).concat(rules.folded);
    const live = v.live.concat(rules.folded.map(() => false)), liveCount = v.live.filter(Boolean).length;
    const raked = !(rules.pre && length === 0 && liveCount === 1);
    const r = E.rakedLayers(committed, live, rules.common, raked && rake ? rake : undefined);
    if (!same(r.pots, v.pots) || !same(E.potLayers(committed, live, rules.common, raked && rake ? rake : undefined), v.pots)) fail('terminal ' + here + ': EM.potLayers differs from the tree');
    if (n !== v.live.length) fail('seat count');
    // the section-1 invariant: for every winner (and a tie of all live seats) the awards less the chips committed sum to common - R
    const m = committed.length, D = rules.common, tol = 1e-12 * Math.max(1, r.T ?? 0);
    for (let w = -1; w < m; w++) {
      const scores = committed.map((_, p) => w < 0 ? 1 : p === w ? 2 : 1), award = E.awardPots(r.pots, scores, Array(m).fill(0));
      let sum = 0; for (let p = 0; p < m; p++) sum += award[p] - committed[p];
      if (!(Math.abs(sum - (D - r.rake)) <= tol)) fail('terminal ' + here + ': the invariant fails (' + sum + ' against ' + (D - r.rake) + ')');
    }
    list.push({ node: here, committed, live, common: rules.common, preflopStart: rules.pre, length, raked: r.raked, T: r.T ?? null, R: r.rake, layers: node[2].map(([amount, eligible]) => ({ amount, eligible })) });
  })([], E.parseBoard(typeof cfg.board === 'string' ? cfg.board : ''), spec.board.length);
  if (index !== spec.nodes.length) fail('node count');
  return list;
}
// Terminal counts of a raked study from the JavaScript tree (base 4: walked through the view of its own game).
function counts(list, rake) {
  const c = { terminals: list.length, capBinds: 0, capNotBinding: 0, rateTimesTEqualsCap: 0, notRaked: 0 };
  for (const t of list) {
    if (!t.raked) { c.notRaked++; continue; }
    if (!rake || rake.cap == null) { c.capNotBinding++; continue; }
    const x = rake.rate * t.T; if (x > rake.cap) c.capBinds++; else if (x === rake.cap) c.rateTimesTEqualsCap++; else c.capNotBinding++;
  }
  return c;
}
// The terminals of a base-4 spec, from the page's own tree of the same rules (for the counts only: the native engine
// builds its own tree). Chips behind give each seat's total (all amounts here are exact in binary).
function externalTerminals(cfg, spec, limit = 4000) {
  const g = E.MultiwayGame(cfg), rules = spec.rules, rake = spec.cash.rake, list = [];
  const freeCards = (used, k) => { const c = []; for (let x = 0; c.length < k; x++) if (!used.includes(x)) c.push(x); return c; };
  (function visit(steps, board, length) {
    if (list.length >= limit) return;
    const v = g.view(steps);
    if (v.kind === 'player') { for (let a = 0; a < v.actions.length; a++) visit(steps.concat(a), board, length); return; }
    if (v.kind === 'chance') { const cards = freeCards(board, length === 0 ? 3 : 1); visit(steps.concat(length === 0 ? { cards } : { card: cards[0] }), board.concat(cards), length === 0 ? 3 : length + 1); return; }
    const committed = rules.prior.map((x, p) => x + (rules.stacks[p] - v.behind[p]) + (rules.pre ? rules.ownAnte[p] : 0)).concat(rules.folded);
    const live = v.live.concat(rules.folded.map(() => false)), raked = !(rules.pre && length === 0 && v.live.filter(Boolean).length === 1);
    const r = E.rakedLayers(committed, live, rules.common, raked && rake ? rake : undefined);
    if (r.rake !== (v.rake ?? 0)) fail('base-4 terminal of ' + spec.studyId + ': rake ' + v.rake + ' against ' + r.rake);
    list.push({ raked: r.raked, T: r.T ?? null, R: r.rake });
  })([], E.parseBoard(typeof cfg.board === 'string' ? cfg.board : ''), spec.board.length);
  return list;
}
const manifest = { about: 'EightMax 5.20 --selftest520 cases, written by tools/cases520.js from the JavaScript engine of this source (cash-5.20-v1). specs/<name>-<updates>.json: protocol-5 specs, trained for <updates> updates; terminals/<same name>: the JavaScript-built terminal pots of a base 1/3 spec with the inputs of the rule; refuse/<name>.json: {spec, message}.', specs: [], refuse: [] };
const built = {};
for (const [name, cfg, updates, base] of SPECS) {
  const spec = E.MultiwayGame(cfg).nativeSpec();
  if (spec.protocol !== 5 || spec.baseProtocol !== base) fail(name + ': protocol ' + spec.protocol + ', base ' + spec.baseProtocol + ' (expected 5, ' + base + ')');
  if (!same(spec.cash, { model: 'cash-5.20-v1', ...cfg.cash.rake ? { rake: cfg.cash.rake } : {}, ...cfg.cash.straddle ? { straddle: cfg.cash.straddle } : {} })) fail(name + ': cash object');
  const file = name + '-' + updates + '.json', entry = { file: 'specs/' + file, name, updates, base, rake: spec.cash.rake || null, straddle: !!spec.cash.straddle, studyId: spec.studyId };
  write('specs/' + file, spec);
  const rules = base === 4 ? spec.rules : E.MultiwayGame({ ...cfg, traversal: 'external' }).nativeSpec().rules;
  write('specs/' + name + '-' + updates + '.case.json', { updates, ...(base !== 4 ? { prior: rules.prior, folded: rules.folded, common: rules.common } : {}) });
  if (base !== 4) {
    const list = terminals(cfg, spec);
    write('terminals/' + file, { spec: 'specs/' + file, rate: spec.cash.rake ? spec.cash.rake.rate : null, cap: spec.cash.rake && spec.cash.rake.cap != null ? spec.cash.rake.cap : null, terminals: list });
    entry.terminals = 'terminals/' + file; entry.counts = counts(list, spec.cash.rake);
  } else if (spec.cash.rake) {
    // base 4: the native engine builds its own tree; the counts come from the JavaScript tree of the same rules
    entry.counts = counts(externalTerminals(cfg, spec), spec.cash.rake);
  }
  manifest.specs.push(entry); built[name] = { cfg, spec };
}
// ---- refusals ----
const clone = x => JSON.parse(JSON.stringify(x));
const plainOf = cfg => { const { cash, ...rest } = cfg; return E.MultiwayGame(rest).nativeSpec(); };
const wrap = (spec, cash) => { const { protocol, ...rest } = clone(spec); return { protocol: 5, baseProtocol: protocol, cash: { model: 'cash-5.20-v1', ...cash }, ...rest }; };
const STRADDLE_ONLY = '5.20 supports a 2 bb straddle by the first seat to act only';
const REFUSE = [];
const refuse = (name, spec, message, source) => REFUSE.push([name, spec, message, source]);
{ const s = clone(built['b4-hu-river-rake5cap1'].spec); delete s.cash; refuse('p5-without-cash', s, 'cash', 'design (no wording given; any message naming the cash object)'); }
{ const s = clone(built['b4-hu-river-rake5cap1'].spec); s.baseProtocol = 2; refuse('p5-base-2', s, 'baseProtocol', 'design (no wording given)'); }
{ const s = plainOf(built['b4-hu-river-rake5cap1'].cfg); s.cash = { model: 'cash-5.20-v1', rake: { rate: 0.05, cap: 1 } }; refuse('cash-on-protocol-4', s, 'cash rules need protocol 5', 'design 3.1'); }
{ const s = plainOf(built['b1-hu-river-rake25cap5'].cfg); s.cash = { model: 'cash-5.20-v1', rake: { rate: 0.25, cap: 5 } }; refuse('cash-on-protocol-1', s, 'cash rules need protocol 5', 'design 3.1'); }
{ const s = plainOf(built['b3-pf3-straddle'].cfg); s.cash = { model: 'cash-5.20-v1', straddle }; refuse('cash-on-protocol-3', s, 'cash rules need protocol 5', 'design 3.1'); }
{ const s = E.MultiwayGame({ ...game('river3-chip'), icm: { payouts: [50, 30, 20] } }).nativeSpec(); refuse('cash-with-icm', wrap(s, { rake: { rate: 0.05 } }), 'cannot be combined with a tournament payoff', 'design section 1 (no wording given; the JavaScript and native wording)'); }
{ const s = E.MultiwayGame({ preflop: { mode: 'shove' }, dealt: 4, common: 0, board: '', stacks: [12, 7, 20, 4], ranges: ['AsAh,7c2d:0.5', 'KsKh:0.75,8c3d', 'QsQh,6d5d', 'JsJh:0.5,9s8s'], privateMode: 'sampled', abstraction: 'exact', evaluationDeals: 128, privateSeed: 1 }).nativeSpec();
  refuse('cash-with-shove', wrap(s, { rake: { rate: 0.05 } }), 'shove', 'design section 1 (no wording given)'); }
{ const s = E.MultiwayGame({ ...pf4, dealt: 2, stacks: [40, 40], ranges: pf4.ranges.slice(0, 2) }).nativeSpec(); refuse('straddle-heads-up', wrap(s, { straddle }), STRADDLE_ONLY, 'design section 2'); }
{ const s = E.MultiwayGame({ ...pf4, dealt: 3, stacks: [2, 50, 50], ranges: pf4.ranges.slice(0, 3) }).nativeSpec(); s.rules.posted = [2, 0.5, 1]; refuse('straddle-short', wrap(s, { straddle }), 'The straddler needs more than 2 bb', 'design section 2'); }
{ const s = clone(built['b4-pf4-straddle'].spec); s.cash.straddle = { seat: 1, amount: 2 }; refuse('straddle-other-seat', s, STRADDLE_ONLY, 'design section 2'); }
{ const s = clone(built['b4-pf4-straddle'].spec); s.cash.straddle = { seat: 0, amount: 3 }; refuse('straddle-other-amount', s, STRADDLE_ONLY, 'design section 2'); }
{ const s = clone(built['b4-pf4-straddle'].spec); s.rules.posted = [0, 0, 0.5, 1]; refuse('straddle-posted-mismatch', s, 'posted blinds do not match the straddle', 'design section 2'); }
{ const s = E.MultiwayGame({ ...pf4, cash: { rake: { rate: 0.05 } } }).nativeSpec(); s.rules.posted[0] = 2; refuse('posted-without-straddle', s, 'posted blinds do not match the straddle', 'design section 2'); }
{ const s = clone(built['b1-hu-river-rake25cap5'].spec); s.cash.straddle = straddle; refuse('straddle-on-base-1', s, STRADDLE_ONLY, 'design section 2'); }
{ const s = clone(built['b4-hu-river-rake5cap1'].spec); s.cash.rake = { rate: 0.3 }; refuse('rate-above-0.25', s, 'must be above 0 and at most 0.25', 'design section 1 (no wording given; the JavaScript and native wording)'); }
{ const s = clone(built['b4-hu-river-rake5cap1'].spec); s.cash.rake = { rate: 0 }; refuse('rate-zero', s, 'must be above 0 and at most 0.25', 'design section 1 (no wording given; the JavaScript and native wording)'); }
{ const s = clone(built['b4-hu-river-rake5cap1'].spec); s.cash.rake = { rate: 0.05, cap: 0 }; refuse('cap-zero', s, 'must be a positive number of bb', 'design section 1 (no wording given; the JavaScript and native wording)'); }
for (const [name, spec, message, source] of REFUSE) { write('refuse/' + name + '.json', { spec, message }); manifest.refuse.push({ file: 'refuse/' + name + '.json', message, source }); }
write('cases.json', manifest);
for (const s of manifest.specs) console.log(s.file + '  base ' + s.base + (s.rake ? ', rake ' + JSON.stringify(s.rake) : '') + (s.straddle ? ', straddle' : '') + (s.counts ? '  ' + JSON.stringify(s.counts) : ''));
console.log(manifest.specs.length + ' specs, ' + manifest.refuse.length + ' refusals written to ' + out);
