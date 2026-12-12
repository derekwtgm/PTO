// EightMax 5.20: the games of Phase 10 (cash games): the base games of tools/games518.js with a rake (cash-5.20-v1).
//
//   node tools/games520.js spec <base> <rake> <grouping> <out.json> [seed]
//   node tools/games520.js three <rake> <out.json>
//
// <rake> is none (the spec equals the base spec of games518.js byte for byte), 0.05:1 (rate 0.05, cap 1 bb),
// 0.05 (rate 0.05, no cap) or 0.1 (rate 0.1, no cap); in general <rate>[:<cap>]. A raked spec is the protocol-5 spec
// of the page (EM.MultiwayGame(cfg).nativeSpec() with cfg.cash = {rake: {rate, cap?}}). <grouping> as in games518.js
// (compact, detailed, ranked, exact; "-" for the game's own).
// "three": a three-seat river game with unequal stacks (4, 12 and 30 bb behind, 6 bb in the pot, exact cards, about
// 30 hands a seat: rg-river3 of games510.js) in which the cap binds in a side pot under 0.05:1 (the three-way all-in
// contests T = 6 + 12 + 16 = 34 bb, 5% of which is 1.7 bb; the side pot of 16 bb is between the two deeper seats).
// Plan rule C1(a). <base> may also be a game of tools/games517.js (for C1(a): rg-hu-river, rg-hu-turn; their rake
// none is games517.js's spec byte for byte; the grouping must then be given). The module exports { spec, three, parseRake }.
'use strict';
const fs = require('node:fs');
const E = require('./loadlib'); for (const l of ['lib_runouts', 'lib_wide', 'lib_river']) require('../web/' + l);
const g510 = require('./games510.js'), g518 = require('./games518.js'), g516 = require('./games516.js'), g517 = require('./games517.js');
// the options of a games517.js game (games516.js resolves its small games the same way)
const options517 = key => g517.added[key] ? g517.added[key].options : key === g516.added.key ? g516.added.options : g516.heldOut[key] ? g516.heldOut[key].options : g510.byKey[key].options;
function parseRake(text) {
  if (text === undefined || text === 'none') return null;
  const m = /^(\d*\.?\d+)(?::(\d*\.?\d+))?$/.exec(String(text));
  if (!m) throw new Error('rake must be none, <rate> or <rate>:<cap> (for example 0.05:1)');
  return m[2] === undefined ? { rate: +m[1] } : { rate: +m[1], cap: +m[2] };
}
// spec(base, rake, grouping, seed): rake null/'none' gives games518's base spec (the same call, so the same bytes)
function spec(base, rake, grouping, seed = 1) {
  const r = typeof rake === 'string' || rake === undefined ? parseRake(rake) : rake;
  if (!g518.GAMES[base] && g517.KEYS.includes(base)) {
    if (!r) return g517.spec(base, grouping, seed);
    return E.MultiwayGame({ ...g510.base, ...options517(base), abstraction: grouping, privateSeed: seed, cash: { rake: r } }).nativeSpec();
  }
  if (!r) return g518.spec(base, 'base', grouping, seed);
  if (!g518.GAMES[base]) throw new Error('unknown game ' + base);
  return E.MultiwayGame({ ...g510.base, ...g518.options(base, 'base'), abstraction: grouping || g518.GAMES[base].grouping, privateSeed: seed, cash: { rake: r } }).nativeSpec();
}
function three(rake, seed = 1) {
  const r = typeof rake === 'string' || rake === undefined ? parseRake(rake) : rake, g = g510.byKey['rg-river3'];
  return E.MultiwayGame({ ...g510.base, ...g.options, abstraction: 'exact', privateSeed: seed, ...(r ? { cash: { rake: r } } : {}) }).nativeSpec();
}
module.exports = { spec, three, parseRake };
if (require.main === module) {
  const [cmd, ...a] = process.argv.slice(2);
  if (cmd === 'spec' && a.length >= 4) fs.writeFileSync(a[3], JSON.stringify(spec(a[0], a[1], a[2] === '-' ? undefined : a[2], a[4] ? +a[4] : 1)));
  else if (cmd === 'three' && a.length >= 2) fs.writeFileSync(a[1], JSON.stringify(three(a[0])));
  else { console.error('usage: node tools/games520.js spec <base> <none|rate[:cap]> <grouping|-> <out.json> [seed] | three <none|rate[:cap]> <out.json>'); process.exit(2); }
}
