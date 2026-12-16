'use strict';
// EightMax 5.37 package S3: the heads-up cfgs (cfg.c format) of the S3 evidence tools, from a fixed generator.
// card = rank*4 + suit (ranks 23456789TJQKA, suits cdhs). Weighted ranges as tests/v536_hu.test.js draws them; "sym" ranges
// depend only on the two ranks and suitedness, so they are invariant under every suit permutation (suit isomorphism applies).
function rng(seed) { let x = seed >>> 0; return () => { x = (x + 0x6D2B79F5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function weights(board, share, seed) {
  const r = rng(seed), dead = new Set(board), w = [];
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) w.push(dead.has(a) || dead.has(b) || r() > share ? 0 : Math.round((0.1 + 0.9 * r()) * 1000) / 1000);
  return w;
}
function sym(share, seed) {   // by (rank a, rank b, suited)
  const r = rng(seed), cls = new Map(), w = [];
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) {
    const k = (a >> 2) * 100 + (b >> 2) * 2 + ((a & 3) === (b & 3) ? 1 : 0);
    if (!cls.has(k)) cls.set(k, r() > share ? 0 : Math.round((0.1 + 0.9 * r()) * 1000) / 1000);
    w.push(cls.get(k));
  }
  return w;
}
const S = (f, t, r) => ({ bet: [[f, f], [t, t], [r, r]], raise: [['', ''], ['', ''], ['', '']] });
const SR = (f, t, r, fr, tr, rr) => ({ bet: [[f, f], [t, t], [r, r]], raise: [[fr, fr], [tr, tr], [rr, rr]] });
// Ks8d5h = 47,25,14; Ks8s5h = 47,27,14 (two-tone: spades/hearts... c<->d swap keeps it); 2c = 0, Ac = 48, 7d = 21
const CFGS = {
  'river-f32': { board: [47, 25, 14, 0, 3], pot: 10, stack: 30, ranges: [weights([47, 25, 14, 0, 3], 0.35, 21), weights([47, 25, 14, 0, 3], 0.3, 22)], sizes: SR('', '', '50,100', '', '', '2.5x,a'), maxBets: 3, gpu: 0 },
  'turn-f32': { board: [47, 25, 14, 0], pot: 5.7, stack: 22.7, ranges: [weights([47, 25, 14, 0], 0.12, 31), weights([47, 25, 14, 0], 0.12, 32)], sizes: SR('', '66,a', '75,a', '', 'a', 'a'), maxBets: 2, gpu: 0 },
  'turn-16': { board: [47, 25, 14, 0], pot: 5.7, stack: 22.7, ranges: [weights([47, 25, 14, 0], 0.2, 33), weights([47, 25, 14, 0], 0.2, 34)], sizes: SR('', '50,100', '66', '', '3x', 'a'), maxBets: 2, compress: 1, gpu: 0 },
  'turn-rake': { board: [47, 25, 14, 0], pot: 6, stack: 20, ranges: [weights([47, 25, 14, 0], 0.15, 35), weights([47, 25, 14, 0], 0.15, 36)], sizes: SR('', '66', '75,a', '', 'a', 'a'), maxBets: 2, rake: { rate: 0.05, cap: 3 }, gpu: 0 },
  'turn-icm': { board: [47, 25, 14, 0], pot: 6, stack: 20, ranges: [weights([47, 25, 14, 0], 0.15, 37), weights([47, 25, 14, 0], 0.15, 38)], sizes: SR('', '66', '75,a', '', 'a', 'a'), maxBets: 2, gpu: 0,
    icm: { x0: 0, dx: 1, b0: 20, u0: Array.from({ length: 47 }, (_, i) => Math.sqrt(i / 46)), u1: Array.from({ length: 47 }, (_, i) => 1 - Math.sqrt(i / 46)) } },
  'flop-f32': { board: [47, 25, 14], pot: 5.7, stack: 22.7, ranges: [weights([47, 25, 14], 0.06, 41), weights([47, 25, 14], 0.06, 42)], sizes: S('50', '66', '75'), maxBets: 1, gpu: 0 },
  'flop-16': { board: [47, 25, 14], pot: 5.7, stack: 22.7, ranges: [weights([47, 25, 14], 0.06, 43), weights([47, 25, 14], 0.06, 44)], sizes: SR('50', '66', 'a', '', '', ''), maxBets: 1, compress: 1, gpu: 0 },
  'flop-allin': { board: [47, 25, 14], pot: 6, stack: 6, ranges: [weights([47, 25, 14], 0.08, 45), weights([47, 25, 14], 0.08, 46)], sizes: SR('a', '', '', '', '', ''), maxBets: 1, gpu: 0 },
  'flop-iso': { board: [47, 27, 14], pot: 5.7, stack: 22.7, ranges: [sym(0.08, 47), sym(0.08, 48)], sizes: S('50', '66', '75'), maxBets: 1, gpu: 0 },
  'flop-iso16': { board: [44, 45, 14], pot: 5.7, stack: 12, ranges: [sym(0.1, 49), sym(0.1, 50)], sizes: SR('66', 'a', 'a', '', '', ''), maxBets: 1, compress: 1, gpu: 0 },
};
// larger flop trees (Ks8d5h) for the memory measurements: 417 to 2568 MiB at the 5.36 estimate; m-e is the reference flop's tree size
const B = [47, 25, 14];
const BIG = {
  'm-a': { board: B, pot: 5.7, stack: 22.7, ranges: [weights(B, 0.25, 61), weights(B, 0.25, 62)], sizes: S('50', '66', '75'), maxBets: 1, gpu: 0 },
  'm-b': { board: B, pot: 5.7, stack: 22.7, ranges: [weights(B, 0.5, 63), weights(B, 0.5, 64)], sizes: S('33,66', '66', '75'), maxBets: 2, gpu: 0 },
  'm-c': { board: B, pot: 5.7, stack: 22.7, ranges: [weights(B, 1, 65), weights(B, 1, 66)], sizes: SR('33,66', '66,a', '75,a', '', 'a', 'a'), maxBets: 2, gpu: 0 },
  'm-d': { board: B, pot: 5.7, stack: 22.7, ranges: [weights(B, 0.7, 67), weights(B, 0.7, 68)], sizes: SR('33,66,a', '66,a', '75,a', '3x', 'a', 'a'), maxBets: 2, gpu: 0, compress: 1 },
  'm-e': { board: B, pot: 5.7, stack: 22.7, ranges: [weights(B, 1, 69), weights(B, 1, 70)], sizes: SR('33,66,a', '66,a', '75,a', '3x,a', 'a', 'a'), maxBets: 2, gpu: 0, compress: 1 },
  // above 4096 MiB (the limit of this machine's runs): measured on a CI runner with more memory (README.txt)
  'm-f': { board: B, pot: 5.7, stack: 40, ranges: [weights(B, 1, 71), weights(B, 1, 72)], sizes: SR('33,66,a', '66,a', '75,a', '3x,a', '3x,a', 'a'), maxBets: 3, gpu: 0, compress: 1 },
  'm-g': { board: B, pot: 5.7, stack: 60, ranges: [weights(B, 1, 73), weights(B, 1, 74)], sizes: SR('33,66,a', '50,100,a', '75,a', '3x,a', '3x,a', 'a'), maxBets: 3, gpu: 0, compress: 1 },
};
module.exports = { CFGS, BIG, weights, sym, rng };
