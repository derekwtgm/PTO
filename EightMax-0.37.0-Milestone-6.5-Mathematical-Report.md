# EightMax Test Workbench 0.37.0, Milestone 6.5: mathematical report (deliverable 7)

## Summary

Milestone 6.5 adds a measured quality layer to the offline solver analysis:
- **Two CFR variants:** sampled multiway MCCFR for preflop and 3 to 6 live seats postflop, and the deterministic heads-up DCFR solver
  for 2 live seats postflop.
- **One-run quality checks**, attached to every native result: hero row trained, node visited, EV 95 % interval, continuation
  fallback, range fallback and heads-up exploitability.
- **Five result classes:** exact, approximate, precomputed, insufficiently-trained, unsupported.
- **Five reference games with independent answers**, used to test the engine and the checks.

The quality gate is **enforced by default**: a native result that fails any check is classed `insufficiently-trained` and shows no
recommendation.

On the reference games:
- The engine's exact best response matches an independent best response to at most 2.4e-15 bb on all 250 MCCFR runs.
- Exploitability falls with the budget about as the square root of the deals on the river games (MCCFR; push/fold faster, slope -1.39) and about in inverse proportion to the iterations (DCFR; log-log slope -0.95 to -1.18).
- The checks are conservative. Where an equilibrium is not unique, they class results as insufficiently trained even when the
  exploitability is small.

**Status:** the checks and classes are implemented and tested on Linux. Several things are **NOT RUN**:
- seed and budget stability inside a single analysis (they run in the study tools only);
- exact multiway exploitability (only sampled lower bounds exist);
- more than one MCCFR thread in the reference runs;
- any Windows run of the reference games.

**No GTO accuracy percentage is stated anywhere**, and every result carries `gtoClaim: false` and `accuracyVerified: false`.

Sources: Workbench dev tree `b8d88a5`, `docs/QUALITY-0.37.0-M6.5.md` (package Q), `docs/POSTFLOP-0.37.0-M6.5.md` (package T),
`docs/STRATEGY-STORE-0.37.0-M6.5.md` (package P), `docs/COVERAGE-0.37.0-M6.5.md` sections 4 and 9 (package C / M2),
`docs/PERFORMANCE-0.37.0-M6.5.md` sections 9 and 10; 5.36 `SOLVER-API-1.0.md`. The reference-game run file is
`evidence/0.37.0-m65/quality/reference-run.json.gz`, with summaries recomputed in `reference-run-resummarised.json.gz`.

## 1. CFR variants and where each is used

| Route | When | Algorithm | Properties |
|---|---|---|---|
| `preflop-mccfr` | every preflop decision | Multiway Monte Carlo CFR of `mwcli` (spec protocols 1, 3, 4, 5); the 6.4 translation byte for byte | Samples deals. The abstraction groups hands (`compact` by default). Training is a pure function of the spec bytes, the deals and the input state; threads, batch and device change no bit (API 5). |
| `mw-mccfr-postflop` | flop, turn or river with 3 to 6 live seats | The same MCCFR, rooted at the street (protocol 4, or 5 with cash rake), with weighted ranges from the linked stages | As above. Ranges come from the engine's own average strategies on the recorded line. |
| `hu-dcfr` | flop, turn or river with 2 live seats | Heads-up discounted CFR, the desktop host's `solver.c`, through `mwcli --hu-solve` | No sampling and no seed. It solves the whole bet-size tree and keeps every combo's own strategy. It stops at the first check with exploitability at or below the target (default 0.5 % of the pot) after at least 10 iterations, or at `maxIter`. |
| refused | more than 6 live seats postflop | - | `unsupported-players` |

DCFR reproducibility:
- With `checkEvery` set (the 6.5 default is 10), the solution is the same at any thread count. Measured at 1, 2 and 4 threads:
  identical solution SHA-256 (PERFORMANCE 9.3).
- With `det=0`, a solve at 2 or more threads is not bit-repeatable on trees with chance nodes (API 5; POSTFLOP "DCFR
  reproducibility" measured the same with the scratch harness).
- With the host schedule (`checkEvery=0`), a run that ends at `maxIter` writes the same bytes, but two runs to a target can stop at
  different iteration counts, so their bytes can differ (API 5).

Bet sizes:
- DCFR defaults: flop bets 33 % / 66 % / all-in; turn 66 % / all-in; river 75 % / all-in; raises 3x and all-in.
- Recorded sizes are added exactly.
- The tree stores amounts in float32. Recorded amounts must match within 1e-3 bb, and an independent JavaScript model of the C code
  reproduces 165 of 165 fixture hero nodes (POSTFLOP 3).

## 2. Result classes

The rules apply in this order, and the first that matches decides (QUALITY 3; `analysis/quality.cjs`).

| Rule | Class | Condition |
|---|---|---|
| R1 | `unsupported` | The model cannot represent the spot (a refusal code is given) |
| R2 | `precomputed` | The source is a chart or precomputed strategy |
| R3 | `exact` | An independently derived closed form or exhaustive enumeration, or an exact best response with a gain of at most `EXACT_GAIN_TOL` = 1e-9 bb for every seat |
| R4 | `insufficiently-trained` | A native result where a required check (`row-trained`, `visits`) is not PASS, or any check that ran FAILED |
| R5 | `approximate` | A native result whose required checks passed and where no check failed (checks not run are listed, not counted as passed) |

- The independent answers of the reference games are class `exact`.
- **No engine result reached `exact`** in these runs.
- The linked analysis never produces `exact`, because a trained strategy is an approximation of the solved model (POSTFLOP 4).
- An `insufficiently-trained` result has source `none` and shows no actions. Its numbers are kept only as withheld detail.
- The coverage matrix uses the word "exact" as a SUPPORT class: the exact line can be solved natively. That is not result class R3
  (COVERAGE 1.1).

**Quality gate.**
- `qualityGate` defaults to `enforce`: a failed check makes the result `insufficiently-trained`.
- `record` is an opt-in for study tools and tests. It keeps the package T class and adds the warning `quality-check-failed`.
- The panel always runs with `enforce`.

QUALITY section 9 still says the checks are "not integrated into the analysis path". That text predates package C. COVERAGE section 4
(review finding Q-4, fix pass C-R2) integrated the checks into `analysis/linked-analyzer.cjs` and made `enforce` the default.

## 3. Checks for undertraining

| Check | Measures | Threshold | Runs in one analysis? |
|---|---|---|---|
| `row-trained` (required) | The hero hand has a stored row whose average is not exactly the uniform start | `UNIFORM_TOLERANCE` 1e-12 | yes (MCCFR); by construction for DCFR |
| `visits` (required) | The node was visited and no action leads to an unvisited decision child | - | yes |
| `ev-ci95` | Half-width of the EV 95 % interval | 2 % of the starting pot | yes, for chip EV in bb; NOT RUN for ICM (payout units) |
| `continuation-fallback` | Share of EV probability mass that passed through states without a stored strategy (uniform substitution) | 0.25 (fails at 0.25 or more) | yes (MCCFR) |
| `range-fallback` | Uniform-fallback share of a seat's range in the linked stages | 0.25 | yes (linked stages); NOT RUN for a preflop root |
| `hu-exploitability` | Exact best response: (gain of seat 0 + gain of seat 1) / 2 | 1.0 % of the starting pot | yes (DCFR); NOT RUN for MCCFR in one analysis |
| `multiway-deviation-gain` | Sampled one-decision deviation gain; FAIL when the lower end of its interval is above the threshold | 1 % of the pot | NOT RUN in one analysis |
| `seed-stability` | Max minus min of an action frequency over 3 or more seeds | 0.05 | NOT RUN in one analysis (study tools only) |
| `budget-stability` | Largest frequency change between budget B and 2B | 0.05 | NOT RUN in one analysis (study tools only) |

A check that did not run is listed as `NOT RUN` and never counted as passed.

The engine's own refusals stay labelled refusals: `no-strategy-row`, `strategy-not-trained`, `solver-training-incomplete`,
`hu-memory-refused` and `solver-timeout`. In the panel, the result shows its class, every failed check with its measured value and
threshold, the EV fallback share per action, the range fallback per stage, and the heads-up exploitability (COVERAGE 9.5).

## 4. EV confidence intervals

- The engine's sampled `--ev` gives a standard error per action. The panel shows the 95 % interval as EV +- 1.96 x standard error.
- Across seeds, `ev-ci95` uses a Student-t interval over the seeds' exact EVs.
- Only EVs with `status: "completed"` are used. A partial or failed EV makes the check FAIL (QUALITY 2, fix Q-1).
- **Sample size (PERFORMANCE 10):** the ci95 half-width falls as N^b, with b fitted between -0.4986 and -0.5006 on six cells. The
  default EV sample size is now **200,000** per route (it was 20,000 in the service and 2,000 in the 6.4 settings).
- At 200,000 samples, 4 of 7 measured cells pass `ev-ci95`. One cash 100 bb cell (`A:c8:100bb:BB:facing-co-open`, 0.3314 bb against
  0.03 bb) would need about 24.3 million samples by the fitted law. That is above the engine maximum of 2,000,000, so this cell cannot
  pass by samples alone.
- **At low budgets, `ev-ci95` decides most outcomes.** At the 6.4 settings (20,000 deals, 2,000 EV samples), 82 of 84 cells that ran
  fail a one-run check, `ev-ci95` in 76 of them (COVERAGE 2.2). Under the enforced gate those results, including the preflop-rooted
  ones, are therefore `insufficiently-trained`.

## 5. Exploitability

- **Heads-up:** exploitability = NashConv / 2 from an **exact** best response, in bb and in % of the starting pot.
  - For MCCFR it comes from `mwcli --gain exact` / `exact-hu`.
  - For DCFR it is the solver's exact best response within its own bet-size tree. `--hu-check64` scores the stored strategy in double
    precision.
  - It is exploitability **within the modelled game**, not in the real game.
- **Multiway:** no exact multiway exploitability is computed (NOT RUN). The only figure is a sampled one-decision deviation gain,
  labelled a **lower bound** on the best-response gain. A PASS on that check does not show closeness to equilibrium.
- **Engine correctness (QUALITY 5.1):** on all 250 MCCFR runs of 5.36, and on the 250 of 5.35, `mwcli --gain exact` equals the
  independent best response of `tools/reference-games-0370m65.cjs` to at most 2.4e-15 bb. For DCFR the difference is at most
  4.2e-4 bb, because the harness prints strategies with 4 decimals.

## 6. Reference games and measured convergence

The independent answers come from `tools/reference-games-0370m65.cjs`, which contains no engine code:
- a 7-card evaluator checked against the 5-card category counts;
- exhaustive enumeration (1,712,304 boards per pair for push/fold);
- a sequence-form LP with equilibrium-set intervals;
- exact best response and closed forms.

| Game | Independent answer |
|---|---|
| `akq-river` (AA / QQ against KK, pot 10, all-in bet 10) | values 7.5 / 2.5 bb; AA bets 1, QQ bets 0.5, KK calls 0.5; KK bets after a check anywhere in [0, 0.5] (a set) |
| `clairvoyance-s050`, `-s200` | bluff share s / (1 + 2s), call 1 / (1 + s); s = 0.5: value 5.333 bb, call 2/3; s = 2: value 6.667 bb, call 1/3 |
| `halfstreet-s050-r13` (13-rank half-street game) | value 5.714 bb; bet aggregate in [0.381, 0.571]; call aggregate 2/3 |
| `pushfold-5bb` (heads-up, 5 bb) | SB value -0.4754 bb; SB shoves AsKs and 5d5c; BB calls AA, KsQh, 98s; unique and pure |

Run settings: 2026-12-12, Linux, 1 thread, 256 MiB, 5 seeds; MCCFR 10,000 x 2^k deals up to 5,120,000; DCFR 10 x 2^k iterations up
to 5,120. The MCCFR engine was a 5.36 Linux development build (`683c99a5df15e7a1`); 5.35 gave byte-identical states, 250 of 250. The
DCFR figures come from a scratch harness linked against the 5.36 `solver.c`, not from `mwcli --hu-solve`.

| Measure | At 10,000 deals / 10 iterations | At 5,120,000 deals / 5,120 iterations | Source |
|---|---|---|---|
| MCCFR exploitability, range over the games (mean over seeds) | 0.011 to 0.091 bb (0.30 to 0.91 % of the pot) | 1.9e-6 to 0.005 bb (1.3e-4 to 0.05 % of the pot) | QUALITY 5.1 item 2 |
| MCCFR slope of log exploitability against log deals | rivers -0.46 to -0.58; push/fold -1.39 | | same |
| DCFR exploitability | 0.06 to 0.46 bb | 4.9e-5 to 1.2e-3 bb; slope -0.95 to -1.18 | same |
| Largest distance of any target frequency from its equilibrium interval, mean over seeds, MCCFR | | AKQ 8.2e-4; clairvoyance 5.6e-4 / 7.1e-4; half street 2.3e-3 (worst seed 3.6e-3); push/fold 3.2e-4 (worst seed 1.1e-3) | QUALITY 5.1 items 3 and 5 |

What the runs show:
- **A small exploitability does not mean frequencies close to the answer.** Push/fold at 80,000 deals has exploitability 0.0023 bb
  (0.15 % of the pot), but the largest distance is 0.21: 5d5c shoves 0.736 to 0.990 over the seeds where the answer is 1 (QUALITY 5.1
  item 4).
- **Equilibrium sets make the stability checks conservative.** On AKQ, clairvoyance and half street, the seeds settle anywhere inside
  the equilibrium set, so `seed-stability` fails at every budget. Every MCCFR result of those three games is
  `insufficiently-trained`, even at 0.0033 bb exploitability. Push/fold, which has a unique equilibrium, becomes `approximate` from
  1,280,000 deals (QUALITY 5.3). A class never becomes more favourable because an equilibrium is not unique. An
  equilibrium-invariant stability measure is an open issue.
- **No MCCFR result was classed `approximate` while its exact exploitability was above the threshold.**
- **Multiway (3-way river, 5 seeds):** the deviation-gain lower bounds pass at every budget, but a hand row's seed spread is 0.09 to
  0.21 at every budget. So no budget is `approximate` (QUALITY 5.1 item 6).

## 7. Fallback influence

Fallback is the uniform strategy the engine substitutes where no stored average exists.
- **Continuation fallback:** the EV mass that passed through such states (`--ev coverage.maxActionFallbackShare`).
- **Range fallback:** the uniform share of a seat's range in the linked stages (`--ranges uniformMass / mass`).

Before and after (COVERAGE 9.6; CI, 5.36 build `4ad76a7d1c929d0c`):

| Where | Before | After (6.5 defaults) |
|---|---|---|
| First-integration hand (BB against CO 2.5), largest action share | 6.4 document on the PC: 46.58 %; 6.4 settings on 5.36: 0.9976 | 0.4659 at 500,000 deals and 200,000 EV samples; 0.4388 at 1,000,000. Class `insufficiently-trained` (`continuation-fallback` and `ev-ci95` FAIL). |
| 134 cells, continuation fallback | 6.4 PC file: measured in 72 cells, largest 1.0, median 0.919, 68 at or above 0.25 | measured in 81 cells, largest 1.0, median 0.361, 53 at or above 0.25 |
| 134 cells, the 79 measured in both runs | 6.4 settings on 5.36 (Linux CI): largest 1.0, median 0.86, 66 at or above 0.25 | largest 1.0, median 0.359, 51 at or above 0.25 |
| 134 cells, stage-range fallback | 6.4 settings on 5.36 (Linux CI): largest 0.855, 22 cells above 0.25 | largest 0.178, 0 cells above 0.25 |

**The largest continuation-fallback share is NOT reduced:** it stays 1.0 in at least one cell, and 0.4659 on the first-integration
hand is about the 6.4 figure. The typical share falls. Every result above a threshold is classed `insufficiently-trained` and shown
with its measured share; none is hidden.

## 8. Training budget, table limit and the strategy store

- **Table limit (5.36, 2048 MiB):** 2^24 rows (1,178,385 deals on the first-integration tree; 5.35: 731,132). At 4096 MiB: 2^25 rows.
  At 4096 MiB, 4,000,000 deals never fit any of the 62 decisions (DECISIONS62 7 and 8). The mechanism of the 5.35 limit was not
  determined.
- **Budget step-down:** when an MCCFR stage hits the table limit, it is retried at 500,000, then 250,000, then 100,000 deals, labelled
  `budget-reduced-table-limit`. 16 of the 134 cells stepped down at the 6.5 defaults (COVERAGE 9.3).
- **Hardware rule v2:** `threadsDeal` = min(logical, 2). It is provisional until the PC thread sweep, which is NOT RUN. DCFR uses 4
  threads on machines with 4 or more logical processors (PERFORMANCE 9.3).
- **Strategy store (STRATEGY-STORE 8):** chunked, paused, resumed, interrupted-and-recovered and store-resumed trainings give the same
  saved state bytes as one uninterrupted run, in every tested case. A stored state is reused only by an engine whose build equals the
  entry's or lists it in `resultCompatibleWith`. These tests ran on Linux; Windows is NOT RUN.

## 9. NOT RUN and limitations

- `mwcli --hu-solve` of the release build in the reference games: NOT RUN. The DCFR figures come from a scratch harness. The
  coverage and 62-decision study used the `--hu-*` verbs of build `4ad76a7d1c929d0c`.
- Exact multiway exploitability: NOT RUN. Multiway figures are sampled lower bounds.
- Seed and budget stability in a single analysis: NOT RUN. They run only in the study tools.
- More than one MCCFR thread in the reference runs, other seed counts than 5, and budgets above 5,120,000: NOT RUN.
- Windows: no reference-game run.
- 5.36 Windows CI (branch eightmax-5.36, build `7f8469d8a33cab7f`): the regression suite FAILs as a job in round 4 (run
  49527344216: 898 passed, 24 failed, 112 skipped) and round 5 (run 49549142817: 904 passed, 18 failed, 112 skipped). The self-tests
  and `test_windows.ps1` (126 passed, 0 failed, 0 skipped) pass in both rounds. Classification of the 18 failures
  (`release-5.36/WINDOWS-CI-REGRESSION-5.36.md` on branch eightmax-5.36): 16 test defects, 1 known pre-existing failure, 1 open
  warning (v52 native host study, cause not established), 0 attributed to the 5.36 program. The known failure is the c1d520
  native/js exploitability check: 8.674e-3 against the bound 6.4495e-3, the same value as on Linux; 29 of 30 checks passed. It is
  documented, not counted as a pass.
- Open: an equilibrium-invariant stability measure; the 3600 s DCFR solve cap, which 4 study entries hit; the mechanism of the 5.35
  table limit.
