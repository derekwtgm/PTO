/* EightMax Test Workbench 0.37.0 Milestone 5: OFFLINE ICM CALCULATOR (Independent Chip Model, Malmuth-Harville).
 *
 * An ANALYTICAL tool only: it turns stacks and a payout structure into each player's expected share of a SIMULATED prize pool. It is never
 * consulted by the simulator, the scripted test policy, the Workbench's automation or any decision path (tests check that no gameplay,
 * capture or input module refers to it), and it is not connected to any solver.
 *
 * MODEL (Malmuth-Harville): the probability that player i wins (finishes 1st) is stack_i / total chips. Given the players already placed,
 * the probability that i takes the next place is i's share of the chips of the players NOT yet placed. Equity_i = sum over places k of
 * P(i finishes k-th) x prize(k). Players with no chips finish after every player with chips (they are already out) and get nothing from
 * the places among the players with chips.
 *
 * CHIP EV vs TOURNAMENT MONEY EQUITY (never confused here):
 *   chipEV        the expected CHIPS - simply the stack (what a chip-EV decision maximises);
 *   chipShare     stack / total chips;
 *   proportional  chipShare x the money still to be paid ("chip-proportional money", what equity would be if money were proportional to
 *                 chips - true only for winner-takes-all);
 *   icmEquity     the Malmuth-Harville expected PRIZE (simulated units);
 *   icmShare      icmEquity / the money still to be paid.
 *
 * ALGORITHM: exact dynamic programming over the subsets of players still unplaced (2^n states, n <= 16), O(2^n n^2). A second, plainly
 * written recursive enumeration of finishing orders (orderEquities, n <= 8) exists only to cross-check it in tests; the closed forms of the
 * ICM validation report and an exact rational implementation (tools/icm-reference-0370m5.py) check both.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WorkbenchICM = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const MAX_PLAYERS = 16;
  class IcmError extends Error { constructor(code, message) { super(message); this.name = 'IcmError'; this.code = code; } }

  function check(stacks, prizes) {
    if (!Array.isArray(stacks) || stacks.length < 1 || stacks.length > MAX_PLAYERS) throw new IcmError('invalid-stacks', 'Give 1 to ' + MAX_PLAYERS + ' stacks');
    if (!stacks.every((s) => Number.isFinite(s) && s >= 0)) throw new IcmError('invalid-stacks', 'Stacks are finite numbers of chips, 0 or more');
    if (!(stacks.reduce((a, b) => a + b, 0) > 0)) throw new IcmError('invalid-stacks', 'At least one player needs chips');
    if (!Array.isArray(prizes) || !prizes.every((p) => Number.isFinite(p) && p >= 0)) throw new IcmError('invalid-prizes', 'Prizes are finite amounts, 0 or more, 1st place first');
    if (prizes.some((p, i) => i > 0 && p > prizes[i - 1])) throw new IcmError('invalid-prizes', 'A lower place never pays more than a higher one');
  }

  /** ICM equity of every player (same order as stacks). prizes: amount for 1st, 2nd, ... (places beyond the list pay 0). */
  function equities(stacks, prizes) { check(stacks, prizes); return compute(stacks, prizes); }
  /** The dynamic programme itself (inputs already checked; prizes may be any non-negative vector, e.g. one place at a time). */
  function compute(stacks, prizes) {
    const live = stacks.map((s, i) => (s > 0 ? i : -1)).filter((i) => i >= 0), n = live.length, S = live.map((i) => stacks[i]);
    const pay = (k) => (k < prizes.length ? prizes[k] : 0), full = (1 << n) - 1;
    // F[mask] = equity vector (over the n live players) of the places still to award when `mask` is the set of players not yet placed;
    // the next place to award is n - popcount(mask) (0-based).
    const F = new Array(1 << n), sumOf = new Float64Array(1 << n), pc = new Uint8Array(1 << n);
    for (let m = 1; m <= full; m++) { const low = m & -m, b = 31 - Math.clz32(low); sumOf[m] = sumOf[m ^ low] + S[b]; pc[m] = pc[m ^ low] + 1; }
    F[0] = new Float64Array(n);
    for (let m = 1; m <= full; m++) {
      const v = new Float64Array(n), k = n - pc[m], T = sumOf[m], prize = pay(k);
      for (let j = 0; j < n; j++) {
        if (!(m & (1 << j))) continue;
        const p = S[j] / T, rest = F[m ^ (1 << j)];
        v[j] += p * prize;
        if (rest) for (let i = 0; i < n; i++) if (i !== j && (m & (1 << i))) v[i] += p * rest[i];
      }
      F[m] = v;
    }
    const out = new Array(stacks.length).fill(0); live.forEach((i, j) => { out[i] = F[full][j]; });
    return out;
  }

  /** Probability that each player finishes in each place (rows: players; columns: places 1..number of players with chips). */
  function placeProbabilities(stacks) {
    check(stacks, []);
    const live = stacks.filter((s) => s > 0).length, rows = stacks.map(() => new Array(live).fill(0));
    for (let k = 0; k < live; k++) { const pr = new Array(live).fill(0); pr[k] = 1; const e = compute(stacks, pr); e.forEach((x, i) => { rows[i][k] = x; }); }
    return rows;
  }

  /** Cross-check: plain enumeration of every finishing order (n <= 8 players with chips). */
  function orderEquities(stacks, prizes) {
    check(stacks, prizes);
    const live = stacks.map((s, i) => (s > 0 ? i : -1)).filter((i) => i >= 0); if (live.length > 8) throw new IcmError('too-many-players', 'The enumeration cross-check is limited to 8 players');
    const out = new Array(stacks.length).fill(0);
    const walk = (left, k, prob) => {
      if (!left.length) return; const T = left.reduce((a, i) => a + stacks[i], 0);
      for (const i of left) { const p = prob * stacks[i] / T; out[i] += p * (k < prizes.length ? prizes[k] : 0); walk(left.filter((x) => x !== i), k + 1, p); }
    };
    walk(live, 0, 1); return out;
  }

  /**
   * The full offline report for a table: stacks (chips), prizes (amount per remaining place, 1st first), bigBlind (optional, for BB).
   * Returns rows [{ index, stack, bigBlinds, chipShare, chipEV, proportional, icmEquity, icmShare, icmMinusProportional }] and totals.
   */
  function report(stacks, prizes, bigBlind) {
    const eq = equities(stacks, prizes), total = stacks.reduce((a, b) => a + b, 0), live = stacks.filter((s) => s > 0).length;
    const money = prizes.slice(0, live).reduce((a, b) => a + b, 0);
    const rows = stacks.map((s, i) => ({ index: i, stack: s, bigBlinds: bigBlind > 0 ? s / bigBlind : null, chipShare: s / total, chipEV: s, proportional: money * s / total, icmEquity: eq[i], icmShare: money > 0 ? eq[i] / money : 0, icmMinusProportional: eq[i] - money * s / total }));
    return { model: 'Malmuth-Harville', analyticalOnly: true, connectedToGameplay: false, totalChips: total, playersWithChips: live, moneyRemaining: money, unpaidBeyondPlayers: prizes.slice(live).reduce((a, b) => a + b, 0), equitySum: eq.reduce((a, b) => a + b, 0), rows };
  }

  /** The prizes still to be paid at a point of a tournament: the payout amounts of the places not yet awarded, 1st first. */
  function remainingPrizes(amountsByPlace, playersLeft) { return amountsByPlace.slice(0, Math.max(0, playersLeft)); }

  return { MAX_PLAYERS, IcmError, equities, placeProbabilities, orderEquities, report, remainingPrizes };
});
