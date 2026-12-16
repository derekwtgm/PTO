# EightMax 5.37: mathematical validation

Package S2 (m66-design section 3.1): the `--ev` policy `averageThenCurrent` and the `samples` cap of 64,000,000. Package S3 (m66-design
section 4): sections 8 (the compact heads-up layout is exact) and 9 (8-bit strategy sums: failed, disabled).
Build **`94e4ca4f56a7eba9`** (Linux `build/linux/mwcli`, sha256 in `validation/5.37/S2/programs-sha256.txt`; it replaces
`2c03b20574616669` after the adversarial review of package S2, whose findings are answered in this file: section 1
rule, section 2 wording, section 4 own-model references, section 5 identity and memory evidence). Every number
below is read from a file under `validation/5.37/S2/`, named next to it. Errors are in **% of the pot** of the game.

## 1. Definitions

For an information set I of a seat, with a stored row, the engine holds the regrets r(I, a) and the average-strategy
sums s(I, a) (reach-weighted sums of the current strategies, linear weighting).

* **average**: s(I, a) / sum_b s(I, b) where the sum is > 0; else undefined (no row, or sums 0).
* **current** (regret matching): r+(I, a) / sum_b r+(I, b) where some regret is > 0; uniform where all regrets are
  <= 0 (the rule of training).
* **averageThenCurrent** (new): the average where it is defined; else, where the row exists, the current strategy
  (uniform where all regrets are <= 0, including all exactly 0: the training rule, design m66 3.1 item 2); else (no
  row) the fallback policy (`fallback`, default uniform). Build `2c03b20574616669` counted a row with all regrets
  exactly 0 as fallback; under `fallback: "foldCheck"` / `"callCheck"` that played a different policy than the design
  specifies (review finding 2). Corrected; `tests/v537_ev.test.js` now checks it with `foldCheck` on a state that has
  such rows (the old program fails that test: 5.0124 vs 4.9603 for one hand and action).
* **Shares.** For an evaluated action a of a hand, each terminal of the continuation carries probability mass. Its
  path is labelled fallback if any policy lookup on it used the fallback, else current if any used the current rule,
  else average; `fallbackShare`, `currentShare`, `averageShare` are the mass fractions of the three labels (they sum
  to 1). `maxActionFallbackShare` keeps its 5.36 meaning (true fallback only); `maxActionCurrentShare` is new.

## 2. Why the current strategy is a reasonable substitute below an action the seat never takes (heuristic)

Below an action that the seat's own average strategy never takes, the seat's own reach is 0. The average strategy at
those information sets is the own-reach-weighted sum of the current strategies (`mw_es_impl.hpp`, average update), so
it is 0/0: undefined, and `policy: "average"` substitutes the uniform fallback there (5.36). External-sampling MCCFR,
however, still traverses those information sets when the seat is the traverser (the traverser enumerates all its own
actions) and updates the regrets there with the counterfactual values, which are weighted by the opponents' (and
chance's) reach, not by the traverser's own reach. The regrets there are therefore trained, and the regret-matching
current strategy there is what training produced against the opponents it met. This is a HEURISTIC justification, not
a theorem: the no-regret guarantees of CFR/MCCFR hold for the AVERAGE strategy; the current strategy against
non-stationary opponents need not approach a best response, and it oscillates. A uniform policy at those nodes is no
response at all (it calls with the worst hands and folds the best ones). Whether the heuristic helps is decided only by
the measurements of section 4, which show a clear gain against best-response references and about no gain against the
equilibrium-continuation reference.

What this does NOT claim: the current strategy of a single iteration is not an equilibrium strategy, and it is noisier
than an average (it oscillates). Where the average exists, `averageThenCurrent` uses it, exactly as `average` does.

## 3. References (computed independently, `validation/5.37/S2/offpath-ev-537.cjs`)

Games (spec protocol 4, river only, so every game is solved exactly): **akq** (AA/QQ vs KK, pot 10, all-in bet 10,
the 5.35 compat fixture); **ladder** (6 vs 6 hands of distinct strengths, pot 10, stacks 30, bets 0.5 and 1 pot, raises
pot and all-in, cap 2); **deep** (8 vs 8 weighted hands, pot 10, stacks 40, cap 3). The tool reads the engine's tree
with `--node`, computes payoffs with its own 7-card ranker and solves the game with the sequence-form linear program
(the simplex of Workbench 6.5 `reference-games-0370m65.cjs`, copied).

* Game values from the LP: akq 2.5 (closed form 2.5), ladder 1.417824, deep 1.594998 (seat 0's value minus half the
  pot, as the tool records it; `equilibria` in the JSON). Information sets: akq 4 / 2, ladder 36 / 36, deep 56 / 56.
* **Self-check** (gate of the run): the tool's evaluator, given the engine's own policy tables, reproduces the
  engine's exact `--ev` for `average` and `averageThenCurrent` on every instance: max |difference| 1.42e-14, tolerance
  1e-9: **PASS**.
* **Instances**: every trained state (MCCFR, the Workbench defaults; budgets 100, 300, 1,000, 10,000, 100,000 and
  1,000,000 deals; seeds 1-5; the action stream seed rule of the Workbench), every decision X, hand h and action a with
  trained average frequency < 0.001 at (X, h) and at least one decision below a. 659 instances (akq 11, ladder 218,
  deep 430), of which 55 have frequency exactly 0.
* **Reference B, best-response continuation**: the opponent posterior at X and the opponent's continuation are the
  trained policy (average, else current where the row exists, else uniform); below a the hero best-responds. B is the
  value of a against the opponent as trained, i.e. what the action is worth now. B's opponent model is the
  `averageThenCurrent` opponent, so for the policy `average` the distance to B also contains the difference between the
  two opponent models (review finding 1: B is partly circular in favour of `averageThenCurrent`).
* **Own-model references B-own and A-own** (added after review): for each policy p, B-own[p] is the hero's best
  response below a to p's OWN opponent model (posterior at X and opponent continuation from p); A-own[p] is the
  equilibrium-continuation range with the posterior at X from p. For `averageThenCurrent` B-own = B and A-own = A. With
  B-own each policy is judged against the best value attainable against the opponent it itself assumes, so the opponent
  model cancels. For `average`, B-own differs from B in 16 of the 25 ladder and 39 of the 51 deep instances where
  `averageThenCurrent` used current rows; A-own differs from A in 0 ladder instances and 1 deep instance of 430 (the
  posteriors at X almost never differ), so A is in effect a common reference independent of either policy.
* **Reference A, equilibrium continuation (a range)**: the same posterior at X; below a the hero best-responds and the
  opponent follows an exact equilibrium strategy. Equilibria are not unique (AKQ: KK's bet after a check may be any
  frequency in [0, 0.5]), so the tool takes several vertices of the opponent's equilibrium polytope (LP optimum,
  pseudo-random objectives, min and max of every sequence; value within 1e-9) and reports [min, max]. The error is
  the distance to that range (0 inside). The range is an inner approximation of the full set (the error is an upper
  bound). Where a vertex leaves an opponent information set unreached, the opponent plays uniform there (counted):
  this happened in 634 of the 659 instances, so A is a weaker reference than B. The ranges are wide: mean width
  147.8 % of the pot (ladder) and 189.0 % (deep) — the equilibrium alone does not determine the value of an action it
  never takes.
* **AKQ closed form**: AA checking (KK may then bet with any frequency x in [0, 0.5]; AA calls) is worth 10 + 10x, i.e.
  [10, 15]. The tool's range for that instance is [10, 15.0] on all 10 states where it occurs: reproduced.

## 4. Results (`validation/5.37/S2/offpath-ev-537.json`, build `94e4ca4f56a7eba9`, 90 states, 122 s, threads 2)

Subset "ATC used current": instances where `averageThenCurrent` reported currentShare > 0 for the action (on the other
instances average and averageThenCurrent are the same policy except where only an opponent row changes). Cells:
error mean / median / max in % of the pot. The comparison columns count instances where averageThenCurrent is closer /
farther / equal compared with average (5.36).

Compared with build `2c03b20574616669`, "ATC used current" grows from 72 to 77 instances (ladder 20 -> 25): the 5
added ladder instances reach rows whose regrets are all exactly 0, now labelled current (uniform) instead of fallback;
with the uniform fallback their EVs are unchanged (they count as "equal"). Instances with any fallback under
`averageThenCurrent`: ladder 15 -> 10, deep 10 (unchanged).

**Table 4a: common references** (B and A use the `averageThenCurrent` opponent model for both policies).

| game, budget | instances | ATC used current | fallback (average) | fallback (ATC) | B: average | B: ATC | B: current | A: average | A: ATC | A: current | ATC vs average (B; A) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| akq all budgets | 11 | 1 | 1 | 0 | 2.12 / 2.12 / 2.12 | 0.00 / 0.00 / 0.00 | 4.22 / 4.22 / 4.22 | 0.01 / 0.01 / 0.01 | 0.00 / 0.00 / 0.00 | 2.12 / 2.12 / 2.12 | 1/0/0; 1/0/0 |
| akq 300 deals | 1 | 1 | 1 | 0 | 2.12 / 2.12 / 2.12 | 0.00 / 0.00 / 0.00 | 4.22 / 4.22 / 4.22 | 0.01 / 0.01 / 0.01 | 0.00 / 0.00 / 0.00 | 2.12 / 2.12 / 2.12 | 1/0/0; 1/0/0 |
| ladder all budgets | 218 | 25 | 30 | 10 | 8.63 / 2.73 / 45.56 | 2.94 / 0.00 / 45.87 | 79.68 / 60.50 / 219.83 | 10.79 / 0.00 / 102.60 | 10.44 / 0.00 / 102.60 | 40.95 / 15.84 / 145.99 | 18/2/5; 3/2/20 |
| ladder 100 deals | 7 | 4 | 7 | 6 | 11.59 / 6.68 / 39.68 | 0.00 / 0.00 / 0.00 | 42.22 / 39.62 / 79.23 | 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 | 5.15 / 6.87 / 13.73 | 2/0/2; 0/0/4 |
| ladder 300 deals | 9 | 5 | 7 | 4 | 19.84 / 20.44 / 45.56 | 13.07 / 0.00 / 45.87 | 53.99 / 60.50 / 84.02 | 10.85 / 1.70 / 29.77 | 10.21 / 3.28 / 28.42 | 46.88 / 33.55 / 112.44 | 4/1/0; 2/1/2 |
| ladder 1000 deals | 41 | 15 | 15 | 0 | 4.62 / 1.36 / 22.21 | 0.55 / 0.00 / 8.27 | 95.52 / 87.04 / 219.83 | 14.37 / 0.00 / 102.60 | 13.99 / 0.00 / 102.60 | 46.17 / 35.55 / 145.99 | 11/1/3; 1/1/13 |
| ladder 10000 deals | 62 | 1 | 1 | 0 | 0.97 / 0.97 / 0.97 | 0.00 / 0.00 / 0.00 | 120.45 / 120.45 / 120.45 | 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 | 76.20 / 76.20 / 76.20 | 1/0/0; 0/0/1 |
| deep all budgets | 430 | 51 | 55 | 10 | 30.79 / 10.24 / 185.83 | 6.15 / 0.00 / 101.34 | 96.57 / 50.00 / 552.02 | 21.01 / 0.00 / 189.74 | 18.00 / 0.00 / 189.99 | 47.18 / 8.18 / 309.02 | 46/5/0; 12/11/28 |
| deep 100 deals | 8 | 4 | 7 | 7 | 38.38 / 13.46 / 123.10 | 0.00 / 0.00 / 0.00 | 102.24 / 86.09 / 275.17 | 19.80 / 19.14 / 60.07 | 18.30 / 2.87 / 70.31 | 107.88 / 156.41 / 226.45 | 4/0/0; 1/2/1 |
| deep 300 deals | 18 | 13 | 14 | 2 | 52.23 / 46.07 / 141.29 | 15.68 / 0.00 / 101.34 | 67.37 / 49.25 / 242.24 | 28.25 / 13.60 / 189.74 | 28.76 / 15.12 / 189.99 | 46.32 / 33.96 / 258.62 | 11/2/0; 2/5/6 |
| deep 1000 deals | 45 | 18 | 18 | 1 | 32.96 / 19.42 / 185.83 | 1.77 / 0.00 / 15.45 | 127.22 / 103.66 / 552.02 | 29.58 / 3.31 / 114.73 | 21.93 / 0.00 / 128.98 | 51.36 / 20.00 / 309.02 | 16/2/0; 5/4/9 |
| deep 10000 deals | 76 | 7 | 7 | 0 | 11.91 / 4.86 / 36.00 | 9.05 / 0.00 / 32.74 | 97.60 / 120.94 / 192.09 | 11.90 / 0.00 / 34.81 | 10.14 / 0.00 / 29.45 | 9.20 / 0.00 / 55.18 | 7/0/0; 3/0/4 |
| deep 100000 deals | 119 | 9 | 9 | 0 | 6.81 / 5.61 / 28.03 | 1.65 / 0.00 / 8.44 | 29.60 / 16.60 / 62.88 | 1.04 / 0.00 / 9.40 | 0.58 / 0.00 / 5.22 | 20.87 / 8.18 / 54.43 | 8/1/0; 1/0/8 |

No instance used current rows in: akq 1000 deals, akq 10000 deals, akq 100000 deals, akq 1000000 deals, ladder 100000 deals, ladder 1000000 deals, deep 1000000 deals.

**Table 4b: own-model references** (each policy against the best response to its own opponent model, B-own, and the
equilibrium-continuation range with its own posterior, A-own; review finding 1). Last column: instances where the
`average` policy's B-own differs from B.

| game, budget | ATC used current | B-own: average | B-own: ATC | B-own: current | A-own: average | A-own: ATC | ATC vs average (B-own; A-own) | average: B-own differs from B |
|---|---|---|---|---|---|---|---|---|
| akq all budgets | 1 | 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 | 0.01 / 0.01 / 0.01 | 0.00 / 0.00 / 0.00 | 0/0/1; 1/0/0 | 1 of 1 |
| akq 300 deals | 1 | 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 | 0.01 / 0.01 / 0.01 | 0.00 / 0.00 / 0.00 | 0/0/1; 1/0/0 | 1 of 1 |
| ladder all budgets | 25 | 4.05 / 0.00 / 45.56 | 2.94 / 0.00 / 45.87 | 2.36 / 0.00 / 48.93 | 10.79 / 0.00 / 102.60 | 10.44 / 0.00 / 102.60 | 2/2/21; 3/2/20 | 16 of 25 |
| ladder 100 deals | 4 | 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 | 0/0/4; 0/0/4 | 2 of 4 |
| ladder 300 deals | 5 | 14.76 / 0.00 / 45.56 | 13.07 / 0.00 / 45.87 | 11.53 / 0.00 / 48.93 | 10.85 / 1.70 / 29.77 | 10.21 / 3.28 / 28.42 | 1/1/3; 2/1/2 | 3 of 5 |
| ladder 1000 deals | 15 | 1.83 / 0.00 / 22.21 | 0.55 / 0.00 / 8.27 | 0.08 / 0.00 / 1.22 | 14.37 / 0.00 / 102.60 | 13.99 / 0.00 / 102.60 | 1/1/13; 1/1/13 | 10 of 15 |
| ladder 10000 deals | 1 | 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 | 0/0/1; 0/0/1 | 1 of 1 |
| deep all budgets | 51 | 24.65 / 0.00 / 188.23 | 6.15 / 0.00 / 101.34 | 6.17 / 0.00 / 160.70 | 21.01 / 0.00 / 189.74 | 18.00 / 0.00 / 189.99 | 21/4/26; 12/11/28 | 39 of 51 |
| deep 100 deals | 4 | 33.40 / 8.61 / 125.00 | 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 | 19.80 / 19.14 / 60.07 | 18.30 / 2.87 / 70.31 | 2/0/2; 1/2/1 | 4 of 4 |
| deep 300 deals | 13 | 47.39 / 21.19 / 142.97 | 15.68 / 0.00 / 101.34 | 7.27 / 0.00 / 57.42 | 28.25 / 13.60 / 189.74 | 28.76 / 15.12 / 189.99 | 8/1/4; 2/5/6 | 12 of 13 |
| deep 1000 deals | 18 | 22.89 / 0.00 / 188.23 | 1.77 / 0.00 / 15.45 | 0.91 / 0.00 / 11.66 | 29.58 / 3.31 / 114.73 | 21.93 / 0.00 / 128.98 | 6/2/10; 5/4/9 | 13 of 18 |
| deep 10000 deals | 7 | 11.51 / 4.86 / 36.00 | 9.05 / 0.00 / 32.74 | 0.00 / 0.00 / 0.00 | 11.90 / 0.00 / 34.81 | 10.14 / 0.00 / 29.45 | 4/0/3; 3/0/4 | 3 of 7 |
| deep 100000 deals | 9 | 1.64 / 0.00 / 10.54 | 1.65 / 0.00 / 8.44 | 53.57 / 0.00 / 160.70 | 1.04 / 0.00 / 9.40 | 0.58 / 0.00 / 5.22 | 1/1/7; 1/0/8 | 7 of 9 |

All instances (including those where nothing changes), mean / median / max:

| game | B: average | B: ATC | B: current | A: average | A: ATC | A: current | B-own: average | B-own: current | A-own: average | A-own: current |
|---|---|---|---|---|---|---|---|---|---|---|
| akq all budgets (11) | 0.19 / 0.00 / 2.12 | 0.00 / 0.00 / 0.00 | 18.36 / 16.28 / 47.75 | 0.21 / 0.00 / 2.25 | 0.20 / 0.00 / 2.25 | 9.09 / 0.00 / 50.00 | 0.00 / 0.00 / 0.00 | 0.00 / 0.00 / 0.00 | 0.21 / 0.00 / 2.25 | 8.90 / 0.00 / 50.00 |
| ladder all budgets (218) | 1.39 / 0.00 / 50.98 | 0.74 / 0.00 / 50.98 | 84.15 / 63.12 / 306.73 | 11.67 / 5.80 / 107.13 | 11.63 / 5.73 / 107.13 | 53.30 / 31.90 / 263.57 | 0.86 / 0.00 / 50.98 | 0.80 / 0.00 / 63.42 | 11.67 / 5.80 / 107.13 | 23.69 / 8.38 / 234.48 |
| deep all budgets (430) | 6.01 / 0.00 / 185.83 | 3.09 / 0.00 / 101.34 | 94.41 / 56.60 / 552.02 | 12.45 / 0.00 / 189.74 | 12.10 / 0.00 / 189.99 | 60.22 / 23.51 / 438.39 | 5.28 / 0.00 / 188.23 | 5.85 / 0.00 / 212.20 | 12.45 / 0.00 / 189.74 | 28.76 / 2.23 / 650.00 |

`current` was refused (422, the node has reach 0 under the pure current policy) in 54 instances; it has no number there.

### Reading

* **The headline of build `2c03b20574616669` was overstated** (review finding 1). Against reference B, which uses the
  `averageThenCurrent` opponent model for both policies, `averageThenCurrent` is closer than `average` in 65 and
  farther in 7 of the 77 instances (5 equal), mean error ladder 8.63 -> 2.94, deep 30.79 -> 6.15 % of the pot. Part of
  that gain is circular: for `average`, B also measures the difference of the opponent model (B-own differs from B in
  16 of 25 ladder and 39 of 51 deep instances).
* **Against each policy's own best-response reference (B-own)**, which removes the opponent-model difference:
  - deep: clearly better: mean 24.65 -> 6.15 % of the pot (median 0 / 0), closer in 21, farther in 4, equal in 26 of 51;
    the maximum falls from 188.23 to 101.34;
  - ladder: about even: mean 4.05 -> 2.94, closer 2, farther 2, equal 21 of 25; the maximum is 45.56 vs 45.87;
  - akq: equal (1 instance, both 0).
* **Against the equilibrium continuation (A; A-own is the same up to one deep instance)**: about even. Closer in 16,
  farther in 13, equal in 48 of the 77 instances; mean ladder 10.79 -> 10.44, deep 21.01 -> 18.00; the deep maximum is
  slightly worse (189.99 vs 189.74). A is wide (section 3) and uses a uniform opponent where a vertex is 0/0, so it
  discriminates little, but it gives no evidence of a gain.
* **Pure `current`** is much worse than both against the common references (B mean 80-97 % of the pot); against its
  own B-own it is close to `averageThenCurrent` overall (all instances: ladder 0.80, deep 5.85 vs 0.74, 3.09) but has
  the largest maxima (212 % deep). The current strategy must not replace a defined average.
* **AKQ**: the policies coincide except in one 300-deal state; there `averageThenCurrent` equals B and lies inside A.
* At 100,000 deals and above (ladder) and at 1,000,000 deals (deep) no instance used current rows: the policy then
  changes nothing.

**Decision** (design 3.1 item 2: "if validation shows it is worse than the fallback, report and do not use"): it is not
worse than the fallback on any reference on average. It is clearly better on deep against its own best-response
reference, about even on ladder and against the equilibrium-continuation reference. It is shipped as an option
(default unchanged: `average`); `currentShare` shows how much of an EV rests on current rows. It is not evidence that
`averageThenCurrent` gives equilibrium off-path values.

## 5. `samples` up to 64,000,000

* The bound check: `samples` 64,000,001 is refused (400, "samples must be from 16 to 64000000"); 64,000,000 is
  accepted (`tests/v537_ev.test.js`).
* Determinism: 2,100,000 samples give the same bits at 1 and 2 threads (same test; 2 threads after review finding 7,
  the 2-thread rule of design 0.2). The block merge order is that of 5.36, so existing requests keep their bits:
  compatibility suite 70/70 (`compat-linux-S2.json`, with `--ranges`), and 15 `--ev` requests (akq, fi-light,
  river-hu, turn-3way; exact and sampled; average and current) against the **5.36 release build `7f8469d8a33cab7f`**
  (`validation/5.36/linux-bin/mwcli`) with 0 differences outside timing and memory fields (`ev-identity-537.json`;
  the first S2 run compared with the S1 build only, review finding 3). This covers requests 5.36 completes; requests
  5.36 refuses can change (`samples` 2,000,001..64,000,000 are accepted; the range message names 64000000).
* Memory (`memory-64M.txt`, script `memory-537.sh`; deep reference game, 8 hands, 2 threads; review finding 4: the
  first evidence used the degenerate akq request): peak RSS 2,000,000 samples 14,000 KiB (5.36 release) and 13,472 KiB
  (new, same EV bits and standard errors); 16,000,000 samples 13,484 KiB in 22.1 s; 64,000,000 samples 14,040 KiB in
  89.3 s. The standard error at 64M is 1/5.662 of that at 2M (sqrt(32) = 5.657). The memory of the new build does not
  grow with `samples`. What 5.36 would have needed above 2,000,000 is COMPUTED, not measured (5.36 refuses such
  requests): one 760-byte accumulator per block of 256 samples, 190 MB at 64,000,000 samples; at 2,000,000 its 5.9 MB
  does not appear in the measured peak (probably reused freed heap; not verified).
* Practical ceiling: `timeLimitMs` is capped at 3,600,000 ms. On this small river game 64M samples take 89 s; at the rate of
  the slowest preflop EV of the 6.6 reconnaissance (m66recon quality.md: 58.3 s per 200,000 samples on 1 thread) one
  hour gives about 12M samples on 1 thread, so callers must cap `samples` by a time budget (design 3.2 item 1).

## 6. Variance reduction (design 3.1 item 3): not implemented

Skipped, because neither unbiasedness nor benefit was demonstrated within this package: no estimator was built and
measured, so nothing can be claimed. Candidates for a later package, with the protocol they must pass:
(a) Rao-Blackwellisation by enumerating the remaining runout cards per sample when the remaining deck is small
(unbiased by the tower rule, the cost grows with the cards enumerated); (b) antithetic or stratified sampling of the
opponent hands (stratified sampling with proportional allocation is unbiased; antithetic pairs need a monotone
coupling to help). Both must keep the block-seeded determinism (one seed per block of 256). Protocol: on the reference
trees, the difference to the exact method within 3 standard errors over many seeds (and a uniform p-value
distribution), and the measured variance ratio at equal time; ship only if both hold.

## 7. Reproduction

```
node validation/5.37/S2/offpath-ev-537.cjs --mwcli <abs path to mwcli> --out <dir> \
  --budgets 100,300,1000,10000,100000,1000000 --seeds 1,2,3,4,5 --games akq,ladder,deep --threads 2
```
About 2 minutes on 2 threads (122 s for build `94e4ca4f56a7eba9`). Version 2 of the tool adds the own-model
references; its summary on build `8dfab8f026bccd3d` (same engine code, earlier fingerprint) was identical. A run of
version 1 with `--threads 1` (development build `a60dd121cc04c9f3`) gave the same summary numbers as on 2 threads.
The rest of the S2 evidence of the final build: `validation/5.37/S2/rerun-evidence.sh` (compatibility suite,
ev-identity, off-path) and `memory-537.sh`.

## 8. Package S3: the compact heads-up layout is exact

Package S3 (m66-design section 4 item 1), build **`e8192df0b53af998`** (after the review; first S3 build
`9b2a6872974ce265`); evidence under `validation/5.37/S3/`, re-run on `e8192df0b53af998`.

**Setting.** The heads-up DCFR solver (`solver.c`) runs vector CFR over the full tree. At a decision node of player p
it keeps, per action a and hand h of p's range, a regret r(a,h) and a strategy sum s(a,h). Below a chance node that
deals a card c, a hand h containing c (or a board card) is *blocked*: it cannot exist in that subtree. Its reach
vector entry is never set from the deal: the chance node passes the opponent's reach with the blocked entries set to
exactly 0, and the hand's own reach likewise.

**Claim 1 (sums).** For a blocked hand h, s(a,h) = 0 at every iteration in both storages. The sum update adds
w_t x pi_p(h) x sigma_t(a,h), with pi_p(h) the player's own reach, which is exactly 0.0f for a blocked hand (a
product with an exact 0 factor). So s(a,h) stays at its initial 0 in float32; in 16-bit storage the quantized value
of 0 is 0 whatever the node scale, and the node scale is a maximum over slots that are all non-negative, so the
blocked slots do not raise it. Dropping these slots and reading them as 0 changes no bit: the average strategy of a
blocked hand is the 0/0 case (uniform, as in `layout=full`) and every unblocked slot is computed by the same
expression on the same operands.

**Claim 2 (float32 regrets).** A blocked hand's regret r(a,h) can be non-zero (a fold terminal pays it a value even
with zero reach), but it is used only to form sigma_t(.,h) of that same hand, which multiplies only that hand's
(zero) reach and counterfactual values. In the vector form no unblocked hand reads it: the regret-matching of hand h
reads r(.,h) only; the node value of hand h is sum_a sigma(a,h) v(a,h); the opponent's reach at a child is
pi(h) x sigma(a,h) per hand. So the unblocked hands' arithmetic is independent of the blocked regrets, and the
compact layout runs, for each unblocked hand, the same float32 operations in the same order (the scatter to the full
index fills the blocked positions with 0, then the 5.36 loop runs over all hands; the regret update gathers the
unblocked hands in ascending order, which is the 5.36 order). Exact equality follows, not approximate equality.

**Scope of the claim (S3 review).** The claims are per iteration: after every iteration the compact state expands to
the full state bit for bit. The solution of a solve is therefore identical when the iterations where the checks fall,
and so where the solve stops, do not depend on speed: under a fixed check schedule (`checkEvery` > 0, the Workbench
uses 10) or with `target=0`. With mwcli's default host schedule (`checkEvery` 0) the checks are placed by measured
time; float32 compact iterations are about 20 to 25 % slower, so the checks fall at other iterations, and with a target above 0 the solve can stop at another iteration
and so give another solution, as any change of machine speed can with that schedule.

**Why 16-bit regrets stay full.** In 16-bit storage a node's regrets share a scale max|r| / 32767 over every slot.
A blocked hand's non-zero regret can be the maximum, so dropping it would change the scale and so the rounding of
every unblocked regret of that node. The compact layout therefore keeps 16-bit regrets in the full layout.

**Checked.** (1) `hu-identity-537.json`: 10 trees (river, turn, flop; float32 and 16-bit; rake; ICM tables; all-in
runouts; two suit-isomorphic flops) x cores gen and avx2 x 1 and 2 threads = 40 cases, each compared with the 5.36
release program `7f8469d8a33cab7f` three times (no option, `layout=full`, `layout=compact`): solution file sha256,
every check's exploitability, `--hu-node precision=full` at 7 or 8 paths per tree (through chance nodes on the turn
and flop trees) and `--hu-check64`: 120 of 120 identical. (2) `rss-537.json`: the solution files of the 9 memory
trees at 30 iterations, 2 threads, both layouts: identical to 5.36. (3) `source/tests/v537_hu.test.js`.
(4) The 5.36 compatibility suite: `compat-linux-S3.json`, 70 of 70 PASS.

## 9. Package S3: 8-bit strategy sums (`sums8`) failed their validation and ship disabled

Design m66 section 4 item 3: precision below 16 bits only with an independent numerical validation. Tool
`validation/5.37/S3/precision-537.cjs`, result `precision-537.json` (build `e8192df0b53af998`, the same exploitability
bits as the first S3 build `9b2a6872974ce265`; 300 iterations, an
exact exploitability every 50, `target=0`, core gen, 2 threads). Each of 11 trees (river, turn and flop trees of
`hu-cfgs-537.cjs`, float32 and 16-bit, rake, ICM tables, all-in runouts, two suit-isomorphic flops, and the 417 MiB
flop `m-a`) is solved three ways: float32 storage (cfg `compress: 0`), 16-bit storage (`compress: 1`) and 16-bit
regrets with 8-bit sums (`sums8=1`, under `EIGHTMAX_HU_SUMS8_EXPERIMENTAL=1`). The exploitability of each final
average strategy is measured twice, independently of the storage being judged: by the solver's float32 evaluation of
the saved strategy and by `--hu-check64` (a double-precision re-evaluation of the solution file).

**Rule (fixed after the development pilots).** The 0.05-point threshold was set after the development pilots
(`dev/precision-pilot-*.json`) had produced the figures the final build reproduces, so it was chosen with the outcome
known (S3 review); the outcome is FAIL and sums8 ships disabled, so no approval rests on it. sums8 passes only if on every tree its final exploitability (both
evaluations) is at most the 16-bit one + 0.05 points of the pot AND at most the float32 one + 0.05 points.

**8-bit design.** Per node a scale max/255 and stochastic rounding with a deterministic dither (a hash of node,
action, iteration and slot). Plain round-to-nearest was tried first on a development build (`dev0000000000000`, not a product
build) and was much worse (turn-f32: 3.89 % of the pot at 300 iterations against 0.072 % for 16-bit;
`validation/5.37/S3/dev/precision-pilot-nearest.json`; with the dither on the same build:
`dev/precision-pilot-dither.json`, the figures the final build reproduces): a small entry never decays, since
v x (1 - 3/t) rounds back to v. The dither makes the rounding unbiased; the remaining error is its variance.

| tree | float32 | 16-bit | sums8 | sums8 - 16-bit | sums8 - float32 | worst of check64 | memMB f32 / 16 / 8 | rule |
|---|---:|---:|---:|---:|---:|---:|---|---|
| river-f32 | 0.0276 | 0.0389 | 0.0458 | +0.0069 | +0.0183 | +0.0183 | 0.3 / 0.3 / 0.3 | pass |
| turn-f32 | 0.0423 | 0.0725 | 0.1002 | +0.0277 | +0.0578 | +0.0578 | 3 / 1.7 / 1.3 | **FAIL** |
| turn-16 | 0.0356 | 0.0499 | 0.0689 | +0.0190 | +0.0333 | +0.0333 | 6.7 / 3.6 / 2.8 | pass |
| turn-rake | 0.0353 | 0.0496 | 0.0621 | +0.0125 | +0.0268 | +0.0268 | 2.7 / 1.5 / 1.2 | pass |
| turn-icm | 0.0114 | 0.0403 | 0.0438 | +0.0035 | +0.0325 | +0.0325 | 2.4 / 1.3 / 1.1 | pass |
| flop-allin | 0.0004 | 0.0012 | 0.0007 | -0.0005 | +0.0004 | +0.0004 | 5.2 / 3.4 / 3 | pass |
| flop-f32 | 0.0171 | 0.0272 | 0.0689 | +0.0418 | +0.0518 | +0.0518 | 89.5 / 50.4 / 40.7 | **FAIL** |
| flop-16 | 0.0293 | 0.0461 | 0.0926 | +0.0465 | +0.0633 | +0.0633 | 101.9 / 56.7 / 45.4 | **FAIL** |
| flop-iso | 0.0171 | 0.0310 | 0.0632 | +0.0321 | +0.0461 | +0.0461 | 95.4 / 51.7 / 40.7 | pass |
| flop-iso16 | 0.0334 | 0.0209 | 0.0302 | +0.0093 | -0.0032 | +0.0093 | 24.2 / 13.7 / 11.1 | pass |
| m-a | 0.0185 | 0.0301 | 0.0394 | +0.0092 | +0.0208 | +0.0208 | 417.3 / 216 / 165.7 | pass |

Exploitability in % of the pot (float32 evaluation; "worst of check64" is the larger of the two check64 differences).
The float32 and check64 evaluations agree to within 5.3e-5 points on every variant. Result: 8 of 11 trees pass, 3 fail
(turn-f32, flop-f32, flop-16); sums8 is worse than 16-bit on 10 of 11 trees, up to 2.54 times its exploitability
(flop-f32; flop-16 2.01, flop-iso 2.04). The estimated memory saving over 16-bit is 19.0 to 23.3 % (stats.memMB) on
the five trees from 13 MiB up.

**Decision.** sums8 FAILED, so it is disabled: `sums8=1` exits 1 with the reason, `--capabilities` reports
`"sums8":{"default":false,"enabled":false,"validated":false,...}`, and the switch `EIGHTMAX_HU_SUMS8_EXPERIMENTAL=1`
exists only to re-run this validation (its output carries `precisionLabel`, "validated: false; experimental run").
Not tried in this package: 8-bit regrets, sums with a shared exponent per block, or more iterations (the gap could
change with the iteration count; this was not measured).
