// EightMax 5.18: bet sizes outside the tree, map-5.18-v1. The mirror of native/map518.hpp: the same operations in
// the same order, so the two give the same doubles (tests/v518.test.js compares them through mwcli --offtree).
//   EM.offTree.mapSize(sizes, x, rule)  sizes: the tree's fractions of the pot, ascending; rule: 'nearest',
//                                       'harmonic' or 'blend'. Returns [{index, weight}] (two entries for 'blend'
//                                       strictly between two sizes).
//   EM.offTree.fraction(node, to)       a bet or raise TO `to` at a node {price, pot, put, facing}: its fraction of
//                                       the pot (of the pot after the call when facing a bet).
//   EM.offTree.mapAmount(node, amounts, to, rule)  amounts: the tree's bets or raises (TO amounts) at the node.
(function (EM) {
'use strict';
const ID = 'map-5.18-v1', SAME = 1e-9, RULES = ['nearest', 'harmonic', 'blend'];
function lowerWeight(A, B, x) { return (B - x) * (1 + A) / ((B - A) * (1 + x)); }
function mapSize(sizes, x, rule) {
  const n = sizes.length; if (!n) return [];
  if (!RULES.includes(rule)) throw new Error('unknown mapping rule (nearest, harmonic or blend)');
  for (let i = 0; i < n; i++) if (Math.abs(sizes[i] - x) <= SAME) return [{ index: i, weight: 1 }];
  if (x < sizes[0]) return [{ index: 0, weight: 1 }];
  if (x > sizes[n - 1]) return [{ index: n - 1, weight: 1 }];
  let j = 0; while (j + 1 < n && sizes[j + 1] < x) j++;
  const A = sizes[j], B = sizes[j + 1], f = lowerWeight(A, B, x);
  if (rule === 'nearest') return [{ index: x - A <= B - x ? j : j + 1, weight: 1 }];
  if (rule === 'harmonic') return [{ index: f >= 0.5 ? j : j + 1, weight: 1 }];
  return [{ index: j, weight: f }, { index: j + 1, weight: 1 - f }];
}
function fraction(node, to) { return (to - node.price) / (node.pot + (node.facing ? node.price - node.put : 0)); }
function mapAmount(node, amounts, to, rule) {
  const sizes = amounts.map(a => fraction(node, a)), x = fraction(node, to);
  return { potFraction: x, targets: mapSize(sizes, x, rule).map(t => ({ index: t.index, to: amounts[t.index], potFraction: sizes[t.index], weight: t.weight })) };
}
EM.offTree = { ID, RULES, lowerWeight, mapSize, fraction, mapAmount };
})(globalThis.EM || (globalThis.EM = {}));
