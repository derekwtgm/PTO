// EightMax 5.20: writes the starter cases of mwcli --selftest520 (protocol-5 specs of base 4) into this directory.
//   node source/tests/selftest520/make_starter.js [5.19 source directory, default /home/user/old519/source]
// The specs are protocol-4 specs of the 5.19 JavaScript engine (tools/games48.js games and linked preflop studies)
// wrapped as protocol 5: "protocol":5, "baseProtocol":4 and "cash" (DESIGN-5.20 section 3.1); a straddle sets
// rules.posted[0] = 2 (section 2). tables.json is a copy of tests/v520-tables.json. Base 1/3 cases are written by
// tools/cases520.js (the 5.20 JavaScript engine) and added beside these.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const old = path.resolve(process.argv[2] || '/home/user/old519/source');
const E = require(path.join(old, 'tools/loadlib')); for (const l of ['lib_runouts', 'lib_wide', 'lib_river']) require(path.join(old, 'web', l));
const g48 = require(path.join(old, 'tools/games48.js'));
const here = __dirname, specs = path.join(here, 'specs'), refuse = path.join(here, 'refuse');
const MODEL = 'cash-5.20-v1';
// protocol 4 -> protocol 5: the wrapper first (as nativeSpec of 5.20 writes it), then the spec's own keys
const wrap = (spec, cash) => { const { protocol, ...rest } = spec; if (protocol !== 4) throw Error('a protocol-4 spec is needed'); return { protocol: 5, baseProtocol: 4, cash: { model: MODEL, ...cash }, ...rest }; };
const straddled = spec => { const s = JSON.parse(JSON.stringify(spec)); const n = s.n, st = s.rules.stacks; s.rules.posted = st.map((x, p) => Math.min(x, p === 0 ? 2 : p === n - 1 ? 1 : p === n - 2 ? 0.5 : 0)); return s; };
const preflop = (n, stacks, ranges, extra = {}) => E.MultiwayGame({ ...g48.base, preflop: { mode: 'linked', opens: '2.5,6', raises: 'a', maxBets: 2, ...(extra.preflop || {}) }, dealt: n, anteType: 'none', common: 0, board: '',
  stacks, ranges, streets: { flop: { bets: 'a', raises: '', maxBets: 1 }, turn: { bets: 'a', raises: '', maxBets: 1 }, river: { bets: 'a', raises: '', maxBets: 1 } }, privateSeed: 1, actionStreams: 'deal', ...extra.cfg }).nativeSpec();
const write = (dir, name, value) => fs.writeFileSync(path.join(dir, name), JSON.stringify(value) + '\n');
const rake = (rate, cap) => ({ rake: cap === undefined ? { rate } : { rate, cap } });
// postflop: heads-up river (pot 10: check-down T = 10 below the cap, a half-pot bet T = 20 with 5% of it equal to the
// 1 bb cap, all-in T = 50 above it), three-seat river with side pots and returned excess, heads-up turn and river
write(specs, 'hu-river-rake5cap1-3000.json', wrap(g48.spec('hu-river', 5201), rake(0.05, 1)));
write(specs, 'river3-rake5cap1-2000.json', wrap(g48.spec('river3-chip', 5202), rake(0.05, 1)));
write(specs, 'hu-turn-rake10-2000.json', wrap(g48.spec('hu-turn', 5203), rake(0.1)));
// preflop: four seats raked (no flop, no drop), four seats straddled and raked, three seats straddled (no rake)
const r4 = ['AsAh,7c2d', 'KsKh,8c3d', 'QsQh,6d5d', 'JsJh,9s8s'];
write(specs, 'pre4-rake5cap3-1500.json', wrap(preflop(4, [20, 20, 20, 20], r4), rake(0.05, 3)));
write(specs, 'pre4-straddle-rake5cap3-1500.json', wrap(straddled(preflop(4, [20, 20, 20, 20], r4, { preflop: { opens: '2.5,6' } })), { ...rake(0.05, 3), straddle: { seat: 0, amount: 2 } }));
write(specs, 'pre3-straddle-1500.json', wrap(straddled(preflop(3, [15, 15, 15], ['AsAh,7c2d', 'KsKh,8c3d', 'QsQh,6d5d'])), { straddle: { seat: 0, amount: 2 } }));
// refusals of whole specs (the built-in ones of the self-test derive theirs from the first raked spec)
const river = wrap(g48.spec('hu-river', 5201), rake(0.05, 1));
const pre = preflop(4, [20, 20, 20, 20], r4);
write(refuse, 'straddle-postflop.json', { spec: { ...river, cash: { model: MODEL, straddle: { seat: 0, amount: 2 } } }, message: '5.20 supports a 2 bb straddle by the first seat to act only' });
write(refuse, 'straddle-and-rake-postflop.json', { spec: { ...river, cash: { model: MODEL, rake: { rate: 0.05 }, straddle: { seat: 0, amount: 2 } } }, message: '5.20 supports a 2 bb straddle by the first seat to act only' });
write(refuse, 'cash-unknown-key.json', { spec: { ...river, cash: { model: MODEL, rake: { rate: 0.05 }, ante: 1 } }, message: 'Unknown key in the cash rules' });
write(refuse, 'rake-unknown-key.json', { spec: { ...river, cash: { model: MODEL, rake: { rate: 0.05, min: 1 } } }, message: 'Unknown key in cash.rake' });
write(refuse, 'no-rake-no-straddle.json', { spec: { ...river, cash: { model: MODEL } }, message: 'needs a rake or a straddle' });
write(refuse, 'rate-above-quarter.json', { spec: { ...river, cash: { model: MODEL, rake: { rate: 0.26 } } }, message: 'rate must be above 0 and at most 0.25' });
write(refuse, 'cap-negative.json', { spec: { ...river, cash: { model: MODEL, rake: { rate: 0.05, cap: -1 } } }, message: 'cap must be a positive number' });
write(refuse, 'cash-not-object.json', { spec: { ...river, cash: 'rake' }, message: 'needs a "cash" object' });
write(refuse, 'posted-without-straddle.json', { spec: wrap(straddled(pre), rake(0.05, 3)), message: 'posted blinds do not match the straddle' });
write(refuse, 'straddle-standard-posted.json', { spec: wrap(pre, { straddle: { seat: 0, amount: 2 } }), message: 'posted blinds do not match the straddle' });
write(refuse, 'shove-mode.json', { spec: wrap(E.MultiwayGame({ ...g48.base, preflop: { mode: 'shove' }, dealt: 4, anteType: 'none', common: 0, board: '', stacks: [12, 7, 20, 4], ranges: r4, batchDeals: 4, actionStreams: 'deal', privateSeed: 1 }).nativeSpec(), rake(0.05)), message: 'cannot be combined with shove mode' });
write(refuse, 'straddle-other-seat.json', { spec: wrap(straddled(pre), { straddle: { seat: 1, amount: 2 } }), message: '5.20 supports a 2 bb straddle by the first seat to act only' });
write(refuse, 'cash-under-protocol-1.json', { spec: { ...g48.spec('hu-river', 5201, { traversal: 'full' }), cash: { model: MODEL, rake: { rate: 0.05 } } }, message: 'cash rules need protocol 5' });
fs.copyFileSync(path.join(here, '..', 'v520-tables.json'), path.join(here, 'tables.json'));
console.log('written: ' + fs.readdirSync(specs).length + ' specs, ' + fs.readdirSync(refuse).length + ' refusals');
