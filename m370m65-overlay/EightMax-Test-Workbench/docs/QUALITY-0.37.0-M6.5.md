# 0.37.0 Milestone 6.5 - quality checks, result classes and reference games (package Q)

This is the mathematical record of package Q (design section 4). Every number below comes from a run listed in section 6, the
measurement file `evidence/0.37.0-m65/quality/reference-run.json.gz` (gzip of the JSON written by
`tools/reference-games-0370m65.cjs --run`; its summaries recomputed by the fix-pass code from the same stored runs are in
`reference-run-resummarised.json.gz`, section 6) or the tests. Nothing here is a GTO claim: the result format carries `gtoClaim: false` and
`accuracyVerified: false`, and no "GTO percentage" is computed or printed anywhere (a test greps the package Q files for it).

## 1. Files

| File | What it does |
|---|---|
| `analysis/quality.cjs` | The quality checks and the result classes, as named constants (`CHECKS`, `THRESHOLDS`, `RESULT_CLASSES`, `RULES`, `STATUS`). Pure computation on engine outputs; no process, no file. |
| `tools/reference-games-0370m65.cjs` | The reference games and their independent answers: a 7-card evaluator, exhaustive equity enumeration, a sequence-form LP (dense two-phase simplex, Bland's rule), equilibrium-set intervals, exact best response, closed forms. No engine code. Writes the fixtures and renders a run as Markdown (`--report`). |
| `tools/convergence-0370m65.cjs` | Cells x K seeds x budgets through the engines (only via `analysis/mwcli-bridge.cjs`), frequencies, spreads, EVs, CIs, fallback shares, exploitability and gains; writes JSON. `runReference` runs every reference game. |
| `tests/fixtures/m65/reference/` | Specs (MCCFR, protocol 4) and configs (DCFR) of the reference games, `answers.json`, a 3-way river cell, `convergence-cells.json`, recorded real 5.36 outputs (`engine-outputs/`). |
| `tests/quality-0370m65.test.cjs`, `tests/reference-games-0370m65.test.cjs`, `tests/convergence-0370m65.test.cjs` | The tests (section 7). |

## 2. Checks (`analysis/quality.cjs`)

Every check returns `{id, status, measured, threshold, unit, method, detail}` with status `PASS`, `FAIL` or `NOT RUN`. A `NOT RUN`
check is listed and never counted as passed.

| Check | Measures | Threshold (named constant) | Unit, method |
|---|---|---|---|
| `row-trained` (required) | the hero hand has a stored row whose average is not exactly the uniform starting strategy | `UNIFORM_TOLERANCE` 1e-12 | `mwcli --node` key / row / average |
| `visits` (required) | the node was visited and no action leads to an unvisited decision child | - | `mwcli --node` visited / childVisited |
| `seed-stability` | max - min of an action frequency over K >= `MIN_SEEDS` (3) independent seeds | `SEED_SPREAD_MAX` 0.05 | frequency 0..1 |
| `budget-stability` | max abs difference of an action frequency (seed means) between budget B and 2B | `BUDGET_DIFF_MAX` 0.05 | frequency 0..1 |
| `ev-ci95` | half-width of the EV 95 % interval: the engine's sampled `ci95`, or Student t over the seeds' exact EVs | `EV_CI95_HALF_MAX_PCT_POT` 2 % of the starting pot | bb |
| `continuation-fallback` | `--ev coverage.maxActionFallbackShare` (EV mass through states without a stored strategy) | `CONTINUATION_FALLBACK_MAX` 0.25 (fails at >=; the 6.4 `FALLBACK_HIGH`) | share |
| `range-fallback` | uniform-fallback mass share of a seat's range (`--ranges uniformMass / mass`, or `--node reachUsesUniform` on an engine without `--ranges`) | `RANGE_FALLBACK_MAX` 0.25 (fails above; the linked-analysis constant) | share |
| `hu-exploitability` | two seats, chip: exploitability = NashConv / 2 = (gain seat 0 + gain seat 1) / 2 from an EXACT best response (`--gain exact` / `exact-hu`, or the DCFR exploitability of the stored strategy) | `HU_EXPLOITABILITY_MAX_PCT_POT` 1.0 % of the starting pot (the linked-analysis constant) | bb and % of the starting pot; method "exact best response" |
| `multiway-deviation-gain` | more than two seats: `--gain sampled` one-decision deviation gain with its 95 % interval | `DEVIATION_GAIN_MAX_PCT_POT` 1 % of the pot; FAIL when the LOWER end of the interval is above it | bb and % of the pot; method "sampled deviation, a LOWER BOUND on the best-response gain" - a PASS does not show closeness to equilibrium |

In the convergence tool, `seed-stability` and `budget-stability` cover the range aggregate of every node and, by default
(`stabilityRows: 'reached'`), EVERY hand row of every node that the hand reaches with own probability reach / weight >=
`STABILITY_ROW_REACH_MIN` (0.01) in at least one seed, plus the hero row; board-blocked rows (weight 0) are left out. `'all'` checks
every hand row; `'hero'` (the aggregate and the hero row only, the default before the fix pass) is an explicit opt-in and is weaker: it
can pass while other played hands are far from the answer (5.3). A summary check over several rows reports the failing row with the
largest measured value; a row whose check did not run makes the whole check `NOT RUN`, never `PASS`. The required checks are
computed over every seed attempted at a budget: a seed whose training failed, or whose query did not give the check, makes them FAIL.
`visits` is read at the hero node. `ev-ci95` uses only EVs with `status: "completed"` (design 0.3 item 6): any seed without a
completed EV makes it FAIL, and partial EVs are left out of the EV summary; it also fails when any seed's own engine `ci95` check fails.

## 3. Result classes and rules

`classify()` applies the rules in this order; the first that matches decides. Each rule is checked by
`tests/quality-0370m65.test.cjs` ("classify - rule R1 ... R5").

| Rule | Class | Condition |
|---|---|---|
| R1 | `unsupported` | the model cannot represent the spot (a refusal code is given) |
| R2 | `precomputed` | the source is a chart / precomputed strategy |
| R3 | `exact` | an independently derived closed form or exhaustive enumeration, or an exact best response whose gain is <= `EXACT_GAIN_TOL` 1e-9 bb for every seat |
| R4 | `insufficiently-trained` | a native result where a required check (`row-trained`, `visits`) is not PASS, or any check that ran FAILED |
| R5 | `approximate` | a native result whose required checks passed and no check failed (checks not run are listed, not passed) |

The independent answers of the reference games (section 4) are class `exact` (R3). No engine result reached `exact` in these runs
(no exact best-response gain was <= 1e-9 bb).

## 4. Reference games and their independent answers

All answers come from `tools/reference-games-0370m65.cjs` (no engine code) and are written to
`tests/fixtures/m65/reference/answers.json`. Frequencies are compared with the INTERVAL of each target over all equilibria (min and
max of the frequency subject to the equilibrium value, LP, tolerance 1e-9); the distance is 0 inside the interval.

| Game | Setting | Independent answer | Check |
|---|---|---|---|
| `akq-river` | the 5.35 fixture `tests/fixtures/m64/akq-baseline.spec.json`: AA / QQ vs KK, pot 10, all-in bet 10 (1 pot), seat 1 may bet after a check | values 7.5 / 2.5 bb; AA bets 1, QQ bets 0.5 (aggregate 0.75), KK calls 0.5, KK bets after a check in [0, 0.5] (an equilibrium SET) | closed form (clairvoyance, s = 1) derived in the test, and the LP |
| `clairvoyance-s050`, `clairvoyance-s200` | board 2c3d7h8s9c; seat 0 AdAh, AcAs (nuts) and QcQd, QhQs, QdQh (air) vs KcKd, KhKs; pot 10, bet s x pot (s = 0.5: 5; s = 2: 20), half street | bluff share of bets s/(1+2s), call P/(P+B) = 1/(1+s): s = 0.5: value 5.333 bb, bet aggregate 0.5333, call 2/3; s = 2: value 6.667 bb, bet aggregate 0.6667, call 1/3 | closed form in the test, and the LP |
| `halfstreet-s050-r13` | the [0,1] half-street game discretised into 13 card ranks: board Ac Kd 7h 4s 2c, a hand ladder 33 < 55 < ... < KK < AA alternating between the seats, bet 0.5 pot | value 5.714 bb, bet aggregate in [0.381, 0.571], call aggregate 2/3; continuous limit (y1 = (1+s)/((1+s)^2 + s/2)) bet share 0.4, call 0.6 | LP on the 13-rank game; the test checks the indifferences and that an abstract N = 30 game is within 0.05 of the continuous solution, and the ladder order with the evaluator |
| `pushfold-5bb` | heads-up push/fold, 5 bb stacks, SB 0.5 / BB 1: SB AsKs, 7h2d, QcJc, 5d5c vs BB AhAd, KsQh, 9s8s, 3c3h (AsKs and KsQh share a card) | SB value -0.4754 bb; SB shoves AsKs and 5d5c and folds the rest; BB calls AA, KsQh, 98s, folds 33; unique and pure | equities by exhaustive enumeration of every board (1,712,304 boards per pair, own 7-card evaluator checked against the 5-card category counts and an independent ranker), LP, and an own best response |

## 5. Results

Run 2026-12-12 on Linux (4 CPUs, node 22), threads 1, memory 256 MiB, ONE engine run at a time. MCCFR: K = 5 seeds (seed s sets
`state.rng = s`, `actionSeed = state.actionRng = mixSeed(s)`), budgets 10,000 x 2^k deals up to 5,120,000. DCFR: one run per
iteration count (deterministic), 10 x 2^k iterations up to 5,120.

Units: distances are frequency distances (0..1) to the equilibrium interval; exploitability is in bb and in % of the STARTING pot of the
game (10 bb for the rivers, 1.5 bb for push/fold). Method: exact best response for every exploitability figure - MCCFR from
`mwcli --gain exact` (it equals the independent best response of `tools/reference-games-0370m65.cjs` to <= 2.4e-15 bb on every run, column
"engine - indep." in the full report), DCFR from the solver's own exact best response ("exploitability within the solved bet-size
tree"; here the tree is the whole game). The mean, min and max are over the 5 seeds.

Selected budgets (every budget is in the full report). "max distance" is the largest distance of any target (aggregates and every hand) of the game; the class and failed checks use the default stability rows (every reached hand row, section 2), recomputed from the stored runs (section 6). DCFR rows: exploitability "solver / double" = the figure the harness printed (6 decimals, resolution 1e-6 bb, shown as printed) / the `--hu-check64` double-precision exploitability of the stored strategy (full precision); % of the pot likewise.

| game | engine | budget | max distance: mean (min..max over seeds) | exploitability bb: MCCFR mean (min..max); DCFR solver / double | % of pot: MCCFR mean; DCFR solver / double | class (failed checks) |
|---|---|---|---|---|---|---|
| akq-river | MCCFR 5.36 | 10000 deals x 5 seeds | 0.0165 (0.0034..0.0325) | 0.0641 (0.0174..0.1035) | 0.6412 | insufficiently-trained (seed-stability, budget-stability, ev-ci95, hu-exploitability) |
| akq-river | MCCFR 5.36 | 80000 deals x 5 seeds | 0.0057 (0.0023..0.0104) | 0.0210 (0.0065..0.0457) | 0.2103 | insufficiently-trained (seed-stability, budget-stability, ev-ci95) |
| akq-river | MCCFR 5.36 | 640000 deals x 5 seeds | 0.0025 (0.0015..0.0040) | 0.0074 (0.0041..0.0123) | 0.0739 | insufficiently-trained (seed-stability, budget-stability, ev-ci95) |
| akq-river | MCCFR 5.36 | 5120000 deals x 5 seeds | 8.17e-4 (7.02e-4..9.60e-4) | 0.0033 (0.0027..0.0038) | 0.0333 | insufficiently-trained (seed-stability, ev-ci95) |
| akq-river | DCFR harness | 10 iterations | 0.1614 | 0.459668 / 0.4597 | 4.5967 / 4.5967 | insufficiently-trained (hu-exploitability, budget-stability) |
| akq-river | DCFR harness | 80 iterations | 0.0178 | 0.071318 / 0.0713 | 0.7132 / 0.7131 | insufficiently-trained (budget-stability) |
| akq-river | DCFR harness | 640 iterations | 0.0024 | 0.007013 / 0.0070 | 0.0701 / 0.0700 | approximate |
| akq-river | DCFR harness | 5120 iterations | 3.00e-4 | 0.001225 / 0.0012 | 0.0123 / 0.0122 | approximate |
| clairvoyance-s050 | MCCFR 5.36 | 10000 deals x 5 seeds | 0.0195 (0.0090..0.0276) | 0.0525 (0.0229..0.0797) | 0.5252 | insufficiently-trained (seed-stability, budget-stability) |
| clairvoyance-s050 | MCCFR 5.36 | 80000 deals x 5 seeds | 0.0055 (0.0014..0.0158) | 0.0105 (0.0042..0.0233) | 0.1051 | insufficiently-trained (seed-stability) |
| clairvoyance-s050 | MCCFR 5.36 | 640000 deals x 5 seeds | 0.0015 (8.19e-4..0.0021) | 0.0042 (0.0011..0.0062) | 0.0416 | insufficiently-trained (seed-stability, budget-stability) |
| clairvoyance-s050 | MCCFR 5.36 | 5120000 deals x 5 seeds | 5.57e-4 (2.53e-4..9.85e-4) | 0.0014 (7.60e-4..0.0023) | 0.0138 | insufficiently-trained (seed-stability) |
| clairvoyance-s050 | DCFR harness | 10 iterations | 0.0222 | 0.060128 / 0.0601 | 0.6013 / 0.6013 | approximate |
| clairvoyance-s050 | DCFR harness | 80 iterations | 0.0018 | 0.007950 / 0.0079 | 0.0795 / 0.0794 | approximate |
| clairvoyance-s050 | DCFR harness | 640 iterations | 8.33e-4 | 0.001005 / 0.0010 | 0.0100 / 0.0101 | approximate |
| clairvoyance-s050 | DCFR harness | 5120 iterations | 4.67e-5 | 0.000063 / 6.44e-5 | 6.33e-4 / 6.44e-4 | approximate |
| clairvoyance-s200 | MCCFR 5.36 | 10000 deals x 5 seeds | 0.0123 (0.0057..0.0224) | 0.0914 (0.0312..0.1466) | 0.9140 | insufficiently-trained (seed-stability, budget-stability, hu-exploitability) |
| clairvoyance-s200 | MCCFR 5.36 | 80000 deals x 5 seeds | 0.0051 (0.0024..0.0071) | 0.0371 (0.0199..0.0655) | 0.3711 | insufficiently-trained (seed-stability, budget-stability) |
| clairvoyance-s200 | MCCFR 5.36 | 640000 deals x 5 seeds | 0.0017 (7.32e-4..0.0029) | 0.0134 (0.0086..0.0220) | 0.1339 | insufficiently-trained (seed-stability, budget-stability) |
| clairvoyance-s200 | MCCFR 5.36 | 5120000 deals x 5 seeds | 7.13e-4 (3.56e-4..8.95e-4) | 0.0050 (0.0030..0.0072) | 0.0496 | insufficiently-trained (seed-stability) |
| clairvoyance-s200 | DCFR harness | 10 iterations | 0.0513 | 0.353144 / 0.3531 | 3.5314 / 3.5312 | insufficiently-trained (hu-exploitability, budget-stability) |
| clairvoyance-s200 | DCFR harness | 80 iterations | 0.0049 | 0.043977 / 0.0440 | 0.4398 / 0.4401 | approximate |
| clairvoyance-s200 | DCFR harness | 640 iterations | 0.0013 | 0.006061 / 0.0061 | 0.0606 / 0.0605 | approximate |
| clairvoyance-s200 | DCFR harness | 5120 iterations | 8.67e-5 | 0.000966 / 9.82e-4 | 0.0097 / 0.0098 | approximate |
| halfstreet-s050-r13 | MCCFR 5.36 | 10000 deals x 5 seeds | 0.0599 (0.0219..0.1208) | 0.0305 (0.0086..0.0415) | 0.3048 | insufficiently-trained (seed-stability, budget-stability) |
| halfstreet-s050-r13 | MCCFR 5.36 | 80000 deals x 5 seeds | 0.0335 (0.0026..0.0655) | 0.0160 (0.0065..0.0298) | 0.1601 | insufficiently-trained (seed-stability, budget-stability) |
| halfstreet-s050-r13 | MCCFR 5.36 | 640000 deals x 5 seeds | 0.0120 (0.0055..0.0218) | 0.0051 (0.0039..0.0061) | 0.0510 | insufficiently-trained (seed-stability, budget-stability) |
| halfstreet-s050-r13 | MCCFR 5.36 | 5120000 deals x 5 seeds | 0.0023 (8.12e-4..0.0036) | 0.0018 (0.0011..0.0028) | 0.0176 | insufficiently-trained (seed-stability) |
| halfstreet-s050-r13 | DCFR harness | 10 iterations | 0.1489 | 0.077588 / 0.0776 | 0.7759 / 0.7759 | insufficiently-trained (budget-stability) |
| halfstreet-s050-r13 | DCFR harness | 80 iterations | 7.83e-4 | 0.003899 / 0.0039 | 0.0390 / 0.0390 | approximate |
| halfstreet-s050-r13 | DCFR harness | 640 iterations | 8.33e-5 | 0.000420 / 4.20e-4 | 0.0042 / 0.0042 | approximate |
| halfstreet-s050-r13 | DCFR harness | 5120 iterations | 8.33e-5 | 0.000049 / 4.90e-5 | 4.91e-4 / 4.90e-4 | approximate |
| pushfold-5bb | MCCFR 5.36 | 10000 deals x 5 seeds | 0.4514 (0.0587..0.8946) | 0.0110 (0.0024..0.0273) | 0.7324 | insufficiently-trained (seed-stability, budget-stability, ev-ci95, hu-exploitability) |
| pushfold-5bb | MCCFR 5.36 | 80000 deals x 5 seeds | 0.2089 (0.1515..0.2637) | 0.0023 (0.0012..0.0035) | 0.1507 | insufficiently-trained (seed-stability) |
| pushfold-5bb | MCCFR 5.36 | 640000 deals x 5 seeds | 0.0205 (0.0031..0.0710) | 1.21e-4 (1.88e-5..3.77e-4) | 0.0081 | insufficiently-trained (seed-stability) |
| pushfold-5bb | MCCFR 5.36 | 5120000 deals x 5 seeds | 3.21e-4 (4.90e-5..0.0011) | 1.89e-6 (2.94e-7..5.90e-6) | 1.26e-4 | approximate |

The full tables (every budget, every target with its interval, the seed spread of every target, the EV and the 5.35 cells) are in
`evidence/0.37.0-m65/quality/reference-run-report.md` (generated with `--report` from `reference-run-resummarised.json.gz`).

### 5.1 What the runs show

1. **The engine's exact best response is right on these games.** On all 250 MCCFR runs of 5.36 (and the 250 of 5.35) the
   exploitability from `mwcli --gain exact` equals the independent best response computed by `tools/reference-games-0370m65.cjs`
   from the strategy read with `--node`: largest absolute difference 2.4e-15 bb. For DCFR the difference is at most 4.2e-4 bb
   (clairvoyance s = 2), because the harness prints strategies with 4 decimals; the same rounding gives the DCFR distances a floor of
   about 5e-5.
2. **Convergence by budget.** MCCFR exploitability falls from 0.011 to 0.091 bb (0.30 to 0.91 % of the pot) at 10,000 deals to
   1.9e-6 to 0.005 bb (1.3e-4 to 0.05 % of the pot) at 5,120,000 deals. On the rivers the endpoint slope of log exploitability
   against log deals is -0.46 to -0.58 (about the square root expected of sampled CFR); on push/fold, whose equilibrium is pure,
   it is -1.39. DCFR falls with an endpoint slope of -0.95 to -1.18 against log iterations, from 0.06 to 0.46 bb at 10 iterations
   to 4.9e-5 to 1.2e-3 bb at 5,120 iterations (solver figures, 6 decimals; `--hu-check64` double precision 4.9e-5 to 1.2e-3 bb). Each figure is an exact best response, in bb and in % of the starting pot.
3. **Distance to the known answer.** At 5,120,000 deals the largest distance of any target frequency from its equilibrium interval
   is, as a mean over the 5 seeds, 8.2e-4 (AKQ), 5.6e-4 and 7.1e-4 (clairvoyance s = 0.5, s = 2), 2.3e-3 (half street) and 3.2e-4
   (push/fold); the worst seed is 3.6e-3 (half street). DCFR at 5,120 iterations: 4.7e-5 to 3.0e-4.
4. **A small exploitability does not mean frequencies close to the answer.** Push/fold at 80,000 deals: exploitability 0.0023 bb
   (0.15 % of the 1.5 bb pot), but the largest distance is 0.21 (over the seeds 5d5c shoves 0.736 to 0.990 and AsKs 0.848 to 1.000,
   where the answer is 1 for both). Hands close to indifference cost little EV when mis-played.
5. **Classes behave as the rules say, and conservatively.** `hu-exploitability` fails only at the smallest budgets (above 1 % of
   the pot). Most remaining `insufficiently-trained` results are seed-stability failures at nodes whose equilibrium is not unique
   (5.3). No MCCFR result was classed `approximate` while its exact exploitability was above the threshold. With the default rows the
   only MCCFR `approximate` results are push/fold from 1,280,000 deals (largest distance to the answer, mean over seeds, 0.005 at
   1,280,000, worst seed 0.018; 3.2e-4 at 5,120,000, worst seed 0.0011). The reverse (`insufficiently-trained` for a result inside the equilibrium
   set) happens and is documented in 5.3.
6. **Multiway (3-way river `tests/fixtures/m65/reference/mw3-river.spec.json`, pot 15 bb, 5 seeds, 5.36).** Sampled one-decision
   deviation gains (4,000 samples each, seat 0 at the root and seat 1 after a bet), labelled as LOWER BOUNDS on the best-response
   gain, never as exploitability:

   | deals | seat 0 at [] (bb: mean over seeds, min..max; % of pot) | seat 1 at [1] | check: largest lower end of the 95 % interval, % of pot | seed spread (largest row, default rows) | budget B vs 2B | class |
   |---|---|---|---|---|---|---|
   | 20,000 | 0.1057 (0.0285..0.1707); 0.70 % | 0.0134 (0.0009..0.0342); 0.09 % | PASS 0.73 | FAIL 0.151 | FAIL 0.079 | insufficiently-trained |
   | 40,000 | 0.0450 (0.0324..0.0508); 0.30 % | 0.0064 (0.0005..0.0137); 0.04 % | PASS -0.01 | FAIL 0.172 | PASS 0.038 | insufficiently-trained |
   | 80,000 | 0.0031 (-0.0335..0.0559); 0.02 % | 0.0093 (-0.0057..0.0266); 0.06 % | PASS 0.01 | FAIL 0.186 | FAIL 0.060 | insufficiently-trained |
   | 160,000 | -0.0017 (-0.0248..0.0368); -0.01 % | -0.0044 (-0.0060..-0.0031); -0.03 % | PASS -0.14 | FAIL 0.091 | PASS 0.018 | insufficiently-trained |
   | 320,000 | 0.0191 (-0.0068..0.0710); 0.13 % | 0.0032 (-0.0060..0.0109); 0.02 % | PASS 0.12 | FAIL 0.212 | NOT RUN (no 640,000) | insufficiently-trained |

   (`convergence-cells-run-resummarised.json.gz`.) With the earlier hero-row default the aggregate spread was 0.106, 0.063, 0.062,
   0.049, 0.091 and 160,000 was `approximate`; with every reached hand row checked, a hand row spreads 0.09 to 0.21 at every budget,
   so no budget is `approximate`. The spread is not monotone in the budget: three-player equilibria need not be unique and the seeds
   may approach different ones. A multiway `approximate` would be weaker than a heads-up one: its only accuracy figure is a lower
   bound. No exact multiway exploitability is reported.

### 5.2 Engines and identity

| Engine | Build id | Program SHA-256 | Source |
|---|---|---|---|
| EightMax 5.36 mwcli (Linux) | `683c99a5df15e7a1` | `a535f74267398ec6a812fbffa489fef68f23da8edf4550e8436a8d8c14787a7d` | the package S build `<dev>/em536/src/build/linux/mwcli`, copied into the package Q scratch dir with its SHA-256 before use |
| EightMax 5.35 mwcli (Linux) | `2e68f567199245a4` | `28c32ebe60e17a069703a3502ea8eb2b56022e5b7c9e30ac14907d0651666e58` | copied from `<dev>/scratch-solver-native/source/build/linux/mwcli` |
| heads-up DCFR, SCRATCH harness | - | `fe7a5b8f103823f96acbf215d51484e97ce8755fb495df2361ebe57cc4fc7fe2` | `tests/fixtures/m65/dcfr-tree/husolve.c` linked against `solver.c`, `cfg.c`, `json.c`, `gpu.c` of the 5.36 source at commit `5218f7f8c34ad3d8f4023c964ddf3dedba06a185` (`solver.c` SHA-256 `39cb0ae8ec171342fc7ebc3f5d03139a1ea57aa4750d350be6a8145c48ba10c0`), gcc `-O3 -DSFX=gen`. It is NOT `mwcli --hu-solve`: the Linux 5.36 mwcli above has no `huSolver` capability. It is reached through the bridge's `huSolve`, `huNode` and `huCheck64` (the design 7.1 interface). |

5.35 and 5.36 gave byte-identical state files for every game, budget and seed: 250 of 250 (`engineIdentity` in the run file). The
AKQ fixture as recorded (`tests/fixtures/m64/akq-baseline.spec.json` with its own seeds, `state.rng` 1 and `actionSeed` 1899539349,
NOT the tool's seed rule) trained 100,000 deals gives the state SHA-256 `21a82c95...8411c` with 5.36, the value recorded for 5.35. Peak memory
of a training run was at most 14.2 MiB; the longest training run took 1.9 s (5,120,000 deals, one thread).

### 5.3 Equilibrium sets and the stability checks

Three of the games have equilibrium SETS, and the stability checks cannot tell a set from undertraining:

- **AKQ**: after a check, KK may bet any frequency in [0, 0.5]. The seeds end anywhere in that interval (0.005 to 0.308 at
  5,120,000 deals; distance 0 for every seed), so `seed-stability` fails at that node at every budget. The same set moves the
  counterfactual value of AA checking (AA almost never checks): AA's check EV is 10.05 to 13.08 bb over the seeds, the range EV of
  the check action 5.02 to 6.54 bb, and `ev-ci95` fails (half-width 0.73 bb against 0.2 bb). Every AKQ MCCFR result is therefore
  `insufficiently-trained` although its exploitability is 0.0033 bb (0.033 % of the pot) at 5,120,000 deals.
- **Clairvoyance**: the three air combos (QcQd, QhQs, QdQh) are strategically equivalent; only their total bluff frequency is
  fixed. The hero hand of the reference cells is the first engine item, QcQd; at 5,120,000 deals the max - min of its own bet
  frequency over the seeds is 0.52 (s = 0.5) and 0.39 (s = 2), while that of the aggregate bet frequency is 5e-4 (s = 0.5).
- **Half street (13 ranks)**: the aggregate bet frequency may be anything in [0.381, 0.571]; the seeds spread 0.061 inside it.

Push/fold has a unique, pure equilibrium; there the stability checks fail only while the strategy is genuinely not there yet.

With the default rows (every reached hand row; `reference-run-resummarised.json.gz`, `reference-run-resummarised-classes.txt`):
every MCCFR result of AKQ, clairvoyance and half street is `insufficiently-trained` at every budget, and push/fold is
`insufficiently-trained` up to 640,000 deals (largest seed spread of a hand row: AsKs 0.886 at 10,000; 5d5c 0.254 at 80,000, 0.290
at 160,000, 0.068 at 640,000) and `approximate` from 1,280,000 deals (5d5c 0.017). On these five games every hand reaches its nodes
with own probability >= 0.01 in some seed, so the default rows give exactly the classes of `stabilityRows: 'all'`
(`reference-run-all-rows-classes.md`, selected budgets, from the original pass; recomputed for every budget by the fix pass).

The earlier default, `stabilityRows: 'hero'` (aggregate and the hero row only; the hero is the first engine item, an arbitrary
choice), gave classes that are NOT evidence of quality, and this document does not use them. On push/fold it gave a non-monotone
sequence: `approximate` at 80,000 deals, `insufficiently-trained` at 160,000 and 320,000 (aggregate seed spread 0.077 and 0.068),
`approximate` again from 640,000. The 80,000 pass came from an aggregate seed spread of 0.040 that happened to be under 0.05 (the
hero hand 7h2d folds in every seed and says nothing about the others), while the largest distance to the unique answer was 0.209 on
average and 0.264 in the worst seed (5d5c shoves 0.736 to 0.990 and AsKs 0.848 to 1.000 where the answer is 1). `'hero'` remains an
opt-in for experiments only.

This is deliberate: a class never becomes more favourable because an equilibrium is not unique, and design 4 asks for seed and
budget stability. An equilibrium-invariant stability measure (for example the hand's EV over the actions it takes with positive
probability) would remove these false alarms; it is not implemented (open issue).

## 6. Runs

All runs: node 22 (`/opt/node22/bin/node`), Linux, 4 CPUs, solver threads 1, memory argument 256 MiB, one engine run at a time from
this package, every work file removed by the bridge after each run (no file over 50 MB was written).

| Run | Call | Result |
|---|---|---|
| reference games, default rows | `runReference` of `tools/convergence-0370m65.cjs` with the 5.36 mwcli, the 5.35 mwcli and the DCFR harness; 5 seeds; budgets 10,000 x 2^k up to 5,120,000 deals; 10 x 2^k up to 5,120 DCFR iterations; threads 1; 256 MiB | 368 s; 500 MCCFR runs and 40 DCFR runs, none failed; `evidence/0.37.0-m65/quality/reference-run.json.gz` (JSON SHA-256 `5db8a773e338f6593eb8d2ca722c7a8291fa20f0089db63cd5ed396b206d6156`), `reference-run-summary.txt`, `reference-run-report.md` |
| reference games, all rows | the same with `stabilityRows: 'all'` | 348 s; the engine figures are identical; `reference-run-all-rows-classes.md` (JSON SHA-256 `c0066dd3037297e75c804df60f9eacb12eab90e6abdcd3bdfbc30475853c852f`, not kept) |
| convergence cells | `tools/convergence-0370m65.cjs --cells tests/fixtures/m65/reference/convergence-cells.json --mwcli` (5.36 copy) `--threads 1 --mem-mib 256` | 3.4 s; `evidence/0.37.0-m65/quality/convergence-cells-run.json.gz` (JSON SHA-256 `c632e38e62886ece554ad961e0766d7a0093133b0d7dd5636e759d592922fc16`) |
| fix pass: summaries recomputed (no engine) | `tools/convergence-0370m65.cjs --resummarise reference-run.json --reference --out ...` and `--resummarise convergence-cells-run.json --cells tests/fixtures/m65/reference/convergence-cells.json --out ...` (default rows) | `reference-run-resummarised.json.gz` (JSON SHA-256 `91eccdf7d5f96fa76c70c39ba4642b78618f0a6e8157cf0dfb2525b6f721e2b7`), `reference-run-resummarised-classes.txt`, `reference-run-report.md` (regenerated from it), `convergence-cells-run-resummarised.json.gz` (JSON SHA-256 `b071b8d7d3f14eabbecd4ae0e38e85a9ae56f09381dc9931e15027b838fee616`). The runs are copied unchanged; only `summary` and the `resummarised` record differ. Control: `--stability-rows hero` reproduces all 140 stored summaries of the original run exactly (class, failed and not-run checks). |

Earlier passes of the reference run (before the stability rows were settled) gave the same engine figures; they are not used.

Recorded engine outputs (`tests/fixtures/m65/reference/engine-outputs/`): the original pass ran `akq-ev-1-exact.json` with the
engine's default 4 threads and the two `--gain exact` / `exact-hu` outputs with 2 (requests without `threads`, run directly, not
through the bridge; milliseconds each). The fix pass re-ran these three with `"threads":1` in the request on the same 5.36 copy
(build `683c99a5df15e7a1`) and the same state (`21a82c95...8411c`): every field is identical except the thread fields and the
timings; the fixtures now hold the single-thread outputs, and a test checks that every thread field of the fixtures is 1.

## 7. Tests

| Test file | Tests | Without an engine | With `EIGHTMAX_M65_MWCLI` (5.36 copy) and `EIGHTMAX_M65_HU` (DCFR harness) |
|---|---|---|---|
| `tests/reference-games-0370m65.test.cjs` | 12 | 12 pass: the evaluator against the 5-card category counts (1,302,540 / 1,098,240 / 123,552 / 54,912 / 10,200 / 5,108 / 3,744 / 624 / 40) and an independent ranker on 4,000 random deals; the LP on textbook problems and an infeasible one; the closed forms; half-street indifferences and the N = 30 continuum check; push/fold by its own enumeration and best response; distances; fixtures up to date; the report's DCFR precision | the same |
| `tests/quality-0370m65.test.cjs` | 9 | 9 pass: every check and rule on recorded real 5.36 outputs; no GTO percentage in the package Q files; the recorded outputs are single-threaded | the same |
| `tests/convergence-0370m65.test.cjs` | 11 | 8 pass, 3 skip | 11 pass: the engine's exact gain equals the independent best response within 1e-9 bb; exploitability and distance fall from 10,000 to 640,000 deals; the 3-way cell's deviation gains are labelled lower bounds, one per requested seat and path; the DCFR runs; plus (no engine) stability rows, partial EVs, failed seeds / hero node / NOT RUN rows, DCFR threads, resummarise |

Fix pass runs (2026-12-12): with `EIGHTMAX_M65_MWCLI` = the current package S Linux 5.36 build `ef359583d4288fdc` (copy, SHA-256
`8f45f9d3d63ff4ed90814a335311ed313f808e53c0e6088a03c04c1834846e8c`; no `huSolver` capability) and `EIGHTMAX_M65_HU` = the DCFR harness
(`fe7a5b8f...c7fe2`): 11 of 11 pass. With `EIGHTMAX_M64_MWCLI` = 5.35 (`28c32ebe...666e58`): 10 pass, 1 skip (no DCFR program). The
convergence cells re-run with build `ef359583d4288fdc` (threads 1, 256 MiB) reproduce all 34 stored state SHA-256 and all 93 node
output SHA-256 of `convergence-cells-run.json.gz`, with the classes of `convergence-cells-run-resummarised.json.gz`.
`--check-fixtures`: every fixture `same`. Isolation tests m4 / m64 / m65: pass.

Workbench suite. The original pass ran `node --test tests/*.test.cjs` (no engine variables): at `72cd5ee` 1769 tests, 1619 pass,
7 fail, 143 skip; on this tree 1794 tests, 1641 pass, 7 fail, 146 skip; the same 7 tests failed in both (checksum manifest, M3
SHA256SUMS, four runner tests, M3.1 integrity). The fix pass did NOT run the whole suite, because this round forbids starting anything
that listens on a port and 117 of the 204 test files of `72cd5ee` mention a host, server, runner, launcher or HTTP. It ran the
other files: the 87 files of `72cd5ee` that do not match `host|server|runner|launcher|http` (case-insensitive) plus the three isolation tests (90 files), and on this
tree the same files plus the three package Q test files (93), `--test-concurrency=2`, no engine variables: `72cd5ee` (git archive)
725 tests, 666 pass, 0 fail, 59 skip; this tree 757 tests, 695 pass, 0 fail, 62 skip (the difference is the 32 package Q tests, 3 of
them skipped without engines). No new failure in that subset; the other 114 files (the same on both trees): NOT RUN in the fix pass.

## 8. Not run

- `mwcli --hu-solve` / `--hu-check64` of a real 5.36 mwcli: NOT RUN (the Linux 5.36 build has no `huSolver` capability). The DCFR
  figures come from the scratch harness named in 5.2.
- Windows `mwcli.exe` 5.36: NOT RUN in package Q (Linux builds only).
- Exact multiway exploitability (`--gain exact` with three seats): NOT RUN; multiway figures are sampled lower bounds only.
- `--gain exact-hu` on a flop or turn root: NOT RUN in package Q (the reference games are rivers and a preflop all-in game).
- Other seed counts than K = 5 for the reference games, and budgets above 5,120,000 deals: NOT RUN.
- More than one solver thread: NOT RUN (all runs single-threaded; the DCFR determinism statement holds for one thread and the one
  core used).

## 9. Open items

- **Not integrated into the analysis path.** `analysis/quality.cjs` is a library used by the convergence tool and the tests only. No
  production path (`analysis/analyzer.cjs`, `analysis/linked-analyzer.cjs`, the service, `src/solver-analysis-result.js`) calls it,
  so the design 4 checks (seed and budget stability, EV CI95, exact-hu exploitability classes) are NOT applied to a Workbench result
  yet; the classes of a Workbench result are still decided by the 6.4 / package T rules. Integration touches package T's files (in
  their own fix pass at the same time) and needs several trainings per analysis (K seeds, B and 2B); which package does it is for the
  main thread to decide.
- **Equilibrium sets.** The stability checks cannot tell an equilibrium set from undertraining (5.3); an equilibrium-invariant
  measure is not implemented. The default rows err on the conservative side.
- **Hero hand of the reference cells** is the first engine item (arbitrary). With the default rows it only selects the
  `row-trained` row and the `visits` node.
- **DCFR harness precision**: strategies with 4 decimals, exploitability with 6 decimals (1e-6 bb). The `--hu-check64` figure is the
  full-precision one. A real `mwcli --hu-solve` run is still to be done once package S ships the verbs.

## 10. Fix pass (review findings Q-1 .. Q-9)

| Finding | What changed | Test |
|---|---|---|
| Q-1 partial EVs | `summariseMccfr` uses only `status: "completed"` EVs; a seed without one makes `ev-ci95` (and `continuation-fallback`) FAIL; the per-seed engine `ci95` check is combined with the Student-t check | `a partial or failed sampled EV is never used` |
| Q-2 doc | 5.3 corrected: under the old hero rows push/fold was non-monotone (80,000 approximate by a seed-noise aggregate pass, 160,000 / 320,000 insufficiently-trained) | - |
| Q-3 hero rows | default stability rows are every reached hand row (`STABILITY_ROW_REACH_MIN` 0.01), `'hero'` is opt-in; reference classes recomputed from the stored runs; the hero-row classes are not used as evidence | `seed and budget stability cover the hand rows`, `default stability rows - a hand that does not reach the node` |
| Q-4 integration | not done in this pass: open item (section 9) | - |
| Q-5 summary | `visits` at the hero node; a failed seed fails the required checks; `NOT RUN` rows propagate; the worst FAIL row is reported | `failed seeds, the hero node and NOT RUN rows are not hidden` |
| Q-6 threads | fixtures re-run with one thread (section 6) | `the recorded engine outputs ran single-threaded` |
| Q-7 DCFR threads | the DCFR summary names the run's reported (or requested) thread count | `DCFR summaries name the thread count` |
| Q-8 wording | 5.2: the fixture's own seeds | - |
| Q-9 DCFR precision | report and table show the solver figure at its 6-decimal resolution next to the `--hu-check64` double figure | `the report shows DCFR exploitability at the resolution it was measured` |
