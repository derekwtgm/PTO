# EightMax Test Workbench 0.37.0, Milestone 6.6, with EightMax 5.37: mathematical report (P2 accuracy)

## Summary

Milestone 6.6 and solver 5.37 change how EVs are estimated and judged. They do not change how strategies are trained.

- **Training is unchanged.** Multiway MCCFR and heads-up DCFR train exactly as in 5.36 for every request 5.36 completes.
  The 5.36 compatibility suite (70 checks: states, node outputs, EV bits and gain bits) passes 70 of 70.
- **EV estimation is new.** Three changes:
  - The sampled `--ev` accepts up to 64,000,000 samples (5.36: 2,000,000).
  - A new opt-in continuation policy, `averageThenCurrent`.
  - A Workbench two-stage EV: if the first EV fails `ev-ci95`, an independent second run with more samples is made, and
    that run is judged alone.
- **Variance reduction: not implemented.** No estimator was shown to be unbiased and better.
- **Value stability is new.** It measures how far node values and action EVs spread over independent runs, and it is
  reported but not used by the gate. Per-hand values are not unique across equilibria in general (section 6.1), so it is
  not an equilibrium-invariant measure. In benchmark B1 it gave PASS 10, FAIL 90 and NOT RUN 98 of 198 planned decisions.
- **Heads-up memory:**
  - The compact heads-up layout is proved and tested to give the same results bit for bit.
  - 8-bit strategy sums FAILED their validation and ship disabled.
- **c1d520 is still an open FAIL on Windows.** The cause is established: FMA contraction in the AVX2 core. The bound was
  not widened.
- **Frozen thresholds are unchanged:** EV CI95 half width at most 2 % of the pot, continuation fallback below 0.25, and
  heads-up exploitability at most 1 % of the pot.

**No GTO accuracy percentage is stated anywhere in this report.** Every result keeps `gtoClaim: false` and
`accuracyVerified: false`. Value stability measures how well independent runs agree. It does not measure distance to an
equilibrium.

Versions:
- Solver 5.37 release build `7f6da16c6019e6a4`, Solver API 1.2.0.
- `resultCompatibleWith` = [`7f8469d8a33cab7f` (5.36), `2e68f567199245a4` (5.35)].
- Release state: 5.37 is **released but NOT fully accepted**, because the Windows regression still has the c1d520
  failure (branch eightmax-5.37, `EightMax/RELEASE-5.37.md`, "Release state" and "Release archive").

Sources:
- Workbench source tree, `docs/`: `EV-AND-FALLBACK-0.37.0-M6.6.md`, `RESOURCE-LIMITS-AND-ABSTRACTION-0.37.0-M6.6.md`,
  `BENCHMARKS-0.37.0-M6.6.md` and `TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md`. The code is `analysis/quality.cjs`.
- This branch: `dev-records-0.37.0-M6.6/` (`DESIGN-0.37.0-M6.6-and-5.37.md`, `bench-b1/`, `b0/`, `q537-r1/`,
  `q537-r2/`, `DEV-CI-ROUND-4.md`).
- Branch eightmax-5.37, under `EightMax/`: `RELEASE-5.37.md`, `MATHEMATICAL-VALIDATION-5.37.md`,
  `WINDOWS-REGRESSION-FIXES-5.37.md`, `WINDOWS-CI-5.37-ROUND-1.md` and `-ROUND-4.md`, `HU-CELLS-5.37-ROUND-1.md` and
  `-ROUND-2.md`, `T-CI-5.37-ROUND-3.md`, `BUILD-IDENTITY-5.37.md` and `validation/5.37/`.

## 1. Training algorithms (MCCFR and DCFR): unchanged

| Route | Algorithm | Change in 6.6 / 5.37 |
|---|---|---|
| `preflop-mccfr`, `mw-mccfr-postflop` (3 to 6 live seats) | Multiway Monte Carlo CFR (external sampling), average strategy with linear weighting | None to the training code. The compatibility suite passes 70/70 with the S2 build and the release build (`EightMax/RELEASE-5.37.md`, packages S2 and T). |
| `hu-dcfr` (2 live seats) | Heads-up discounted CFR over the whole bet-size tree | New opt-in storage options only: `layout=compact`, `sums8` (disabled) and checkpoints (section 7). The defaults give the 5.36 bytes. |

The benchmark trained the same amounts in B0 and B1 (`dev-records-0.37.0-M6.6/bench-b1/BENCH-REPORT.md`, "Aggregates"):

| | B0 | B1 |
|---|---:|---:|
| MCCFR deals, 134 cells | 74,276,608 | 74,276,608 |
| DCFR iterations, 134 cells | 5,830 | 8,680 |

The extra 2,850 DCFR iterations all come from the 3 heads-up cells that B0 refused and B1 solved on a labelled abstracted
tree (`approximate-abstracted`: 1,200 + 1,310 + 340 iterations; per-cell tables of the same file; section 9). The improvement in
quality approval from B0 to B1 therefore comes from the EV side (sections 2 to 4), not from more MCCFR training.

The heads-up DCFR time limit is now derived from a measured time model of the tree:
- `limit = min(ceiling, max(floor, 1.5 x predicted))`, with a floor of 3,600 s and a ceiling of 14,400 s.
- By default the analysis time limit still caps every solve.

(`docs/RESOURCE-LIMITS-AND-ABSTRACTION-0.37.0-M6.6.md` section 1.)

## 2. EV estimation

### 2.1 The estimator and its interval

`mwcli --ev` (sampled) estimates the EV of every action of the hero hand under a continuation policy.
- It uses N Monte Carlo samples in blocks of 256, with common random numbers across actions.
- For each action it reports the mean and the standard error s_a / sqrt(N).
- `ev-ci95` takes the largest 95 % half width over the actions, h = max_a z s_a / sqrt(N). It passes when h is at most
  t = 0.02 x the starting pot. This rule and its threshold are unchanged from 6.5.

(`docs/EV-AND-FALLBACK-0.37.0-M6.6.md` section 1.1.)

### 2.2 Up to 64,000,000 samples (5.37)

- The `samples` range is now 16 to 64,000,000. 64,000,001 is refused, and 64,000,000 is accepted
  (`EightMax/MATHEMATICAL-VALIDATION-5.37.md` section 5).
- Determinism: 2,100,000 samples give the same bits at 1 and 2 threads. The block merge order is that of 5.36, so
  existing requests keep their bits. 15 `--ev` requests gave 0 differences against the 5.36 release program, outside
  timing and memory fields (same section).
- Memory does not grow with the sample count. On the deep reference game (8 hands, 2 threads), peak RSS was:

  | samples | peak RSS | time |
  |---|---:|---:|
  | 2,000,000 | 13,472 KiB | - |
  | 16,000,000 | 13,484 KiB | 22.1 s |
  | 64,000,000 | 14,040 KiB | 89.3 s |

- The standard error at 64M is 1/5.662 of the one at 2M. The 1/sqrt(N) law predicts 1/sqrt(32) = 1/5.657.
- In practice the sample count is limited by time, not by the cap. `timeLimitMs` is at most 3,600,000 ms. At the
  slowest preflop rate seen in the 6.6 reconnaissance (58.3 s per 200,000 samples on 1 thread), one hour gives about
  12M samples (same section).

### 2.3 Two-stage EV (Workbench, package Q)

If the first run (N1 samples, half width h1) fails `ev-ci95`, the Workbench asks for

    N2 = ceil( N1 x (h1 / t)^2 x 1.2 )

- The predicted second half width is t / sqrt(1.2) = 0.913 t.
- N2 is capped by the engine maximum (`evMaxSamples`: 64,000,000 on 5.37, 2,000,000 on 5.35/5.36) and by a time budget
  (default 600,000 ms).
- If N2 is above a cap, there is no second run. `ev-ci95` stays FAIL, with the needed N2 recorded (decision `capped`,
  warning `ev-samples-capped`).

(`docs/EV-AND-FALLBACK-0.37.0-M6.6.md` section 1.2.)

**The runs are never pooled.** Only the second run is judged.
- Conditional on N2, which depends only on first-stage data, the second run is a fixed-size sample mean from new
  streams, so its interval keeps its nominal coverage: P(EV in CI2) = E[P(EV in CI2 | N2)] = 0.95.
- Pooling both runs would add optional-stopping bias.
- A second run that fails or does not complete leaves the first-stage FAIL standing.

(`docs/EV-AND-FALLBACK-0.37.0-M6.6.md` section 1.3.)

**Independence of the random streams is "up to counted overlaps", not by construction.**
- The EV generator is a 32-bit Weyl sequence, so every stream walks the same cycle of 2^32 states.
- The second seed is chosen so that no block stream of stage 2 starts where a stream of stage 1 starts.
- Streams that come close to each other are counted and recorded, not prevented. Example: 200,000 -> 1,329,320
  samples gives 16,243,704 cross-run stream pairs. Of these, 12 / 86 / 721 are within 1,000 / 10,000 / 100,000 steps.
- The same kind of overlap exists inside any single run.

(`docs/EV-AND-FALLBACK-0.37.0-M6.6.md` section 1.4.)

**Measured on a short real check** (5.37 build `2c03b20574616669`, 20,000 deals per stage, 2,000 first-stage samples):

| decision | policy | h1 (bb) | t (bb) | N2 | h2 (bb) | judged `ev-ci95` |
|---|---|---:|---:|---:|---:|---|
| first-in-CO, flop, 3-way | averageThenCurrent | 0.99779 | 0.166 | 86,711 | 0.15181 | PASS |
| first-in-CO, flop, 3-way | average | 1.00113 | 0.166 | 87,292 | 0.15083 | PASS |
| first-in-CO, preflop | averageThenCurrent | 1.08260 | 0.046 | 1,329,320 | 0.04217 | PASS |
| first-in-CO, preflop | average | 1.09885 | 0.046 | 1,369,540 | 0.04209 | PASS |

- The measured second half widths are within 0.5 % of the predicted t / sqrt(1.2) (-0.47 % to +0.42 %).
- The preflop decision still FAILS `continuation-fallback` under both policies. Its largest action fallback share was
  0.4535 (stage 1) and 0.4518 (stage 2, the judged run) under `averageThenCurrent`, and 0.484 and 0.4906 under
  `average`; all are above 0.25.
  Under the default gate it is therefore `insufficiently-trained` and shows no recommendation.
- These are four runs of one scenario: an illustration of the mechanics, not a benchmark.

(`docs/EV-AND-FALLBACK-0.37.0-M6.6.md` section 5.)

**In benchmark B1** (134 cells), the two-stage decisions were:

| decision | count |
|---|---:|
| `secondRun` | 62 |
| `notNeeded` | 15 |
| `notApplicable` | 2 |
| `capped` | 2 |

In the B1 per-cell table, 24 of the 62 judged second runs used more than 2,000,000 samples (the 5.35/5.36 maximum); the
largest used 55,844,524. The 2 `capped` cells (`C:c8:100bb:facing-4bet` and `C:c6:100bb:facing-4bet`) had no second run
and keep their stage-1 `ev-ci95` FAIL.

Counted from the per-cell table of the same file:

| failed check | B0 cells | B1 cells |
|---|---:|---:|
| `ev-ci95` | 64 | 2 |
| `continuation-fallback` | 53 | 39 |
| `row-trained` | 3 | 3 |

The B0 counts agree with `dev-records-0.37.0-M6.6/b0/README.md`. Section 4 explains why the fallback figures of B0 and
B1 are not directly comparable.

(`dev-records-0.37.0-M6.6/bench-b1/BENCH-REPORT.md`, "134 cells B1" aggregates and per-cell tables.)

## 3. The `averageThenCurrent` policy

### 3.1 Definition and justification

The policy has three steps, applied at each information set:
1. Use the normalized average strategy where its sums are positive.
2. Otherwise, where the row exists, use the regret-matching **current** strategy. It is uniform where every regret is
   at most 0, including all exactly 0, which is the rule used in training.
3. Otherwise (no row), use the fallback policy (default uniform).

Shares are reported per action: `averageShare`, `currentShare` and `fallbackShare`, which sum to 1.
`maxActionFallbackShare` keeps its 5.36 meaning: true fallback only. (`EightMax/MATHEMATICAL-VALIDATION-5.37.md`
section 1.)

Why it can help:
- Below an action that a seat never takes, the seat's own reach is 0, so the average strategy there is 0/0, undefined.
- External-sampling MCCFR still updates the traverser's regrets there, weighted by the opponents' reach.
- The current strategy is therefore a trained response there. The uniform fallback is no response at all.

**This is a heuristic, not a theorem.** The CFR guarantees hold for the average strategy. The current strategy
oscillates and need not approach a best response. Where an average exists, `averageThenCurrent` uses it exactly as
`average` does. (Section 2 of the same file.)

### 3.2 Validation on exactly solved river games

Setup:
- Games: **akq** (AA/QQ against KK), **ladder** (6 against 6 hands) and **deep** (8 against 8 weighted hands). All are
  river-only, so each was solved exactly by a sequence-form LP that is independent of the engine.
- Data: 90 trained states (budgets 100 to 1,000,000 deals, seeds 1 to 5) and 659 off-path instances (actions with a
  trained frequency below 0.001).
- Self-check: the tool's evaluator reproduces the engine's exact `--ev` to at most 1.42e-14 (tolerance 1e-9). **PASS.**
- The AKQ closed form [10, 15] for AA checking is reproduced on all 10 states where it occurs.

(`EightMax/MATHEMATICAL-VALIDATION-5.37.md` section 3; `validation/5.37/S2/offpath-ev-537.json`.)

Results on the 77 instances where `averageThenCurrent` actually used current rows. Errors are in % of the pot, mean
over instances.

| reference | game | `average` | `averageThenCurrent` | closer / farther / equal |
|---|---|---:|---:|---|
| B-own (best response to each policy's own opponent model; the fair comparison) | deep (51) | 24.65 | 6.15 | 21 / 4 / 26 |
| B-own | ladder (25) | 4.05 | 2.94 | 2 / 2 / 21 |
| B-own | akq (1) | 0.00 | 0.00 | 0 / 0 / 1 |
| A (equilibrium-continuation range) | ladder | 10.79 | 10.44 | 3 / 2 / 20 |
| A | deep | 21.01 | 18.00 | 12 / 11 / 28 |

(Section 4, tables 4a and 4b.)

Reading the results:
- Against its own best-response reference, the policy is clearly better on deep. The maximum error falls from 188.23
  to 101.34 % of the pot. On ladder it is about even.
- Against the equilibrium-continuation reference it is about even: closer in 16, farther in 13, equal in 48 of 77. The
  deep maximum is slightly worse (189.99 against 189.74).
  - Reference A is wide (mean width 147.8 % of the pot on ladder and 189.0 % on deep).
  - In 634 of the 659 instances, reference A uses a uniform opponent where an equilibrium vertex leaves an information
    set unreached.
  - So A discriminates little.
- The first headline figures (build `2c03b20574616669`: closer 65, farther 7) used a reference that partly favoured the
  new policy. They are kept only with that caveat (review finding 1).
- Pure `current` is much worse against the common references (mean errors of 80 to 97 % of the pot against B). It must
  not replace a defined average.
- At 100,000 deals and above (ladder) and at 1,000,000 deals (deep), no instance used current rows. At those budgets
  the policy changes nothing.
- **Decision:** the policy is not worse than the fallback on any reference on average. It ships as an option; the
  engine default stays `average`. **It is not evidence of equilibrium off-path values.**
- Only two-player river trees were validated exactly. Multiway trees and earlier streets have no exact reference: NOT
  RUN.

### 3.3 Use in the Workbench

- `evPolicy: auto` (the default) uses `averageThenCurrent` when the engine lists it in `capabilities.features.evPolicies`,
  and `average` otherwise.
- An explicit `averageThenCurrent` request on an engine that does not list it is refused with `engine-feature-missing`.
  It is never emulated.
- In B1, 81 cells used `averageThenCurrent`. In B0, all 134 used `average`.

(`docs/EV-AND-FALLBACK-0.37.0-M6.6.md` section 2; `bench-b1/BENCH-REPORT.md` aggregates.)

## 4. Fallback: measured, gated, never hidden

`continuation-fallback` is still computed on the **true** fallback share, with the frozen threshold 0.25. Under
`averageThenCurrent`, rows that have trained regrets but no average sums move from "fallback" to "current". **The
measured set is therefore strictly smaller, and a 6.6 fallback share is not directly comparable with a 6.5 one.**
- On the four real-check runs the largest action fallback share moved from 0.484 to 0.4535 (preflop) and from 0.2025
  to 0.165 (flop).
- The current share is reported next to it and does not gate (`current-continuation`).
- Every result lists `fallbackByAction`: per action, the frequency f_a, the shares, and the contribution
  f_a x fallbackShare_a.

(`docs/EV-AND-FALLBACK-0.37.0-M6.6.md` sections 2 and 3.)

134-cell sample (`bench-b1/README.md`, `bench-b1/BENCH-REPORT.md`):

| | B0 (6.5, 5.36, policy `average`) | B1 (6.6, 5.37, `averageThenCurrent` where available) |
|---|---:|---:|
| median continuation-fallback share (81 measured decisions) | 36.1 % | 23.9 % |
| cells failing `continuation-fallback` (at or above 0.25) | 53 | 39 |
| largest continuation-fallback share in the per-cell table | 1.0 | 0.993 |
| median node current share | - | 0.015 |
| median node fallback share | - | 0.068 |

- **The median fallback target (< 15 %) is missed on the 134-cell sample (23.9 %).**
- The largest share is still close to 1.
- No measurement splits the median's fall between its two causes: the narrower fallback definition, and the judged
  second EV run.

Other sets (`bench-b1/README.md`):
- Unseen set (64 decisions, B1): median 13.6 % over 35 measured decisions. This is below the 15 % target, but only 35
  of 64 decisions have a measured share, and availability (17 of 64) and approval (10 of 64) on this set are far below
  their targets (section 9).
- 62-decision study, B1: median 6.5 %, 2.6 %, 1.6 %, 1.0 % and 0.5 % at budgets 100,000 to 2,000,000. The B0 medians
  were 13.2 %, 21.8 %, 14.3 %, 17.9 % and 9.0 %.

## 5. Variance reduction: not implemented

The design allowed variance reduction only with demonstrated unbiasedness and benefit. **No estimator was built or
measured, so nothing is claimed.** (`EightMax/MATHEMATICAL-VALIDATION-5.37.md` section 6.)

Candidates recorded for a later package:
- Rao-Blackwellised enumeration of the remaining runouts.
- Stratified or antithetic opponent sampling.

The protocol these must pass:
- Keep the block-seeded determinism.
- Stay within 3 standard errors of the exact method over many seeds, with a uniform p-value distribution.
- Show a measured variance ratio at equal time.

## 6. Stability measures and their results

### 6.1 Definition (`value-stability`, reported, not gating)

- Over K of at least 3 independent seeds (training seed, deal stream and EV seed all different), the check takes:
  - the node value of the hero hand, v_k = sum_a f_a,k x EV_a,k;
  - the EV of every action whose mean frequency is at least 0.05.
- For each series it computes the Student-t 95 % **prediction** half width for one more run:
  t_0.975(K-1) x sd x sqrt(1 + 1/K).
- It passes when the largest half width is at most 2 % of the pot, the frozen EV threshold.
- It is NOT RUN when fewer than 3 seeds give a result.
- `classify` never counts it, so the gate is unchanged from 6.5.

(`docs/EV-AND-FALLBACK-0.37.0-M6.6.md` section 4; `analysis/quality.cjs` `checkValueStability`.)

**Correction to the design text.** In a two-player zero-sum game, only the **game value** is unique across equilibria
(the minimax theorem). Per-hand node values and action EVs are not unique in general.

A counterexample with one decision: player 2 cannot see player 1's hand, and the payoffs make player 2 indifferent.
Then every mix is an equilibrium and the per-hand value v(h1) can take any value in [-1, 1].

Results are labelled as follows:
- Two players, chip payoffs, no rake: "the game value is unique; per-hand values ... only in special cases ...
  stability, not accuracy".
- Two players with rake or ICM payoffs: "no uniqueness theorem".
- Multiway: "multiway: no uniqueness theorem; stability, not accuracy".

A PASS means only that independent runs agree within 2 % of the pot. **It is not a distance to an equilibrium.**

The 6.5 `seed-stability` (spread of action frequencies) and `budget-stability` checks keep their 0.05 thresholds. They
are still NOT RUN inside a single analysis (`analysis/quality.cjs` `THRESHOLDS`).

### 6.2 Results

Benchmark B1, 3 seeds, 198 planned decisions (`bench-b1/README.md`, "Value stability"; the multiway column is from
`bench-b1/BENCH-REPORT.md`, "Value stability"):

| street | decisions | PASS | FAIL | NOT RUN | of which multiway |
|---|---:|---:|---:|---:|---:|
| preflop | 87 | 4 | 64 | 19 | 45 |
| flop | 38 | 4 | 5 | 29 | 20 |
| turn | 36 | 1 | 9 | 26 | 20 |
| river | 37 | 1 | 12 | 24 | 21 |
| total | 198 | **10** | **90** | **98** | 106 |

- The 98 NOT RUN are not passes.
- Preflop values are unstable between independent runs at the benchmark budget (64 of 87 FAIL). This agrees with the
  low preflop approval and is a finding, not a defect of the measure.
- Smoke runs (6 planned decisions) gave PASS 2, FAIL 2, NOT RUN 2 in both rounds: round 1 on build `e8192df0b53af998`
  and round 2 on release build `7f6da16c6019e6a4` (`q537-r1/README.md`, `q537-r2/README.md`).
- One local smoke example on the unseen set, 3 seeds at 100,000 deals: `U66:t6:river:02` gave node values of 20.30,
  4.78 and 0.78 bb. The prediction half width was 52.2 bb (148.7 % of the pot), so the check FAILS
  (`docs/BENCHMARKS-0.37.0-M6.6.md`).

## 7. Heads-up DCFR storage: what is exact and what failed

### 7.1 Compact layout: identical results, proved and tested

Two claims are proved (`EightMax/MATHEMATICAL-VALIDATION-5.37.md` section 8):

1. **Strategy sums of a blocked hand are always exactly 0.** The update multiplies by the hand's own reach, which is
   exactly 0.0f. So dropping these slots changes no bit.
2. **Float32 regrets of a blocked hand are read only by that same hand.** Its reach and values are 0, so the arithmetic
   of unblocked hands is the same operations in the same order.

Limits of the claim:
- 16-bit regrets stay in the full layout. A blocked hand's regret can set the node's shared scale.
- The claim is per iteration. A solve gives an identical solution under a fixed check schedule (`checkEvery` > 0, as
  the Workbench uses) or with `target=0`. With a time-placed default schedule and a target, the solve can stop at
  another iteration.

Tests:

| check | result | source |
|---|---|---|
| heads-up identity with the 5.36 release program: 10 trees (river, turn, flop; float32 and 16-bit; rake; ICM tables; all-in runouts; suit-isomorphic flops) x cores gen/avx2 x 1/2 threads = 40 cases, 120 comparisons | **PASS**, all identical | `validation/5.37/S3/hu-identity-537.json` |
| same, on CI, Linux, pinned gcc-13 | **PASS**, 40 cases, 120 comparisons | `EightMax/T-CI-5.37-ROUND-3.md` |
| same for the shipped Windows `mwcli.exe` | **NOT RUN** | `EightMax/RELEASE-5.37.md` |
| B0-refused cell solved by 5.36 and 5.37 (`B:c8:100bb:flop:3bet:facing-bet`, 30 iterations) | **PASS**, identical solution in both layouts; compact saves 245.9 MiB (3.59 %) | `EightMax/HU-CELLS-5.37-ROUND-1.md` |

The memory saving is 3 to 7 % on the measured trees, which is far less than the refused cells need (section 9).

### 7.2 8-bit strategy sums: FAILED, disabled

Validation method:
- 11 trees, 300 iterations each.
- Exploitability of the final average was measured twice: by the solver's float32 evaluation and by a double-precision
  re-evaluation (`--hu-check64`).
- Rule: on every tree, sums8 must be within 0.05 points of the pot of both the 16-bit and the float32 result.
- The rule was fixed after the development pilots, so it was chosen with the outcome known. The outcome is FAIL, so no
  approval rests on it.

(`EightMax/MATHEMATICAL-VALIDATION-5.37.md` section 9; `validation/5.37/S3/precision-537.json`.)

Failed trees:

| tree | 16-bit | sums8 | sums8 - float32 | rule |
|---|---:|---:|---:|---|
| turn-f32 | 0.0725 | 0.1002 | +0.0578 | **FAIL** |
| flop-f32 | 0.0272 | 0.0689 | +0.0518 | **FAIL** |
| flop-16 | 0.0461 | 0.0926 | +0.0633 | **FAIL** |

Values are exploitability in % of the pot.

- 8 of 11 trees pass and 3 fail.
- sums8 is worse than 16-bit on 10 of 11 trees, up to 2.54 times its exploitability (flop-f32).
- The estimated memory saving over 16-bit would have been 19.0 to 23.3 % on the five trees of 13 MiB and more.
- **Decision:** `sums8=1` is refused (exit 1) unless the re-validation switch `EIGHTMAX_HU_SUMS8_EXPERIMENTAL=1` is
  set, and `--capabilities` reports `validated: false`.
- Not measured: whether the gap changes with more iterations.

### 7.3 Checkpoints

A resumed DCFR solve gives the uninterrupted solve's bits: stop iteration, solution, exploitability and later checks.
This holds after a normal end, after SIGKILL, and with a target. Checkpoints need `checkEvery` > 0 and `det=1`.
(`EightMax/RELEASE-5.37.md`, package S3.)

## 8. Validation against reference games: what ran, what passed, what did not run

| Reference | What ran in 6.6 / 5.37 | Result |
|---|---|---|
| AKQ river (closed form) | Off-path EV of `averageThenCurrent`. The closed form [10, 15] for AA checking was reproduced on 10 of 10 states. | PASS (self-check 1.42e-14) |
| River games solved exactly by LP (ladder 6v6, deep 8v8) | 659 off-path instances against best-response and equilibrium-continuation references (section 3.2) | Measured errors reported; the policy is not worse than the fallback on any reference on average |
| Best responses | B and B-own references (hero best response below the action); engine exact `--ev` reproduced by the independent evaluator | PASS (self-check) |
| Exhaustive trees, heads-up | Compact layout against 5.36 on 10 trees, 40 cases, 120 comparisons; the cells' solution identity; the c1d520 trajectory over 1,000 iterations against an independent JS core | PASS (identity); c1d520 FAIL with the automatic core (section 10) |
| Heads-up precision | sums8 against 16-bit and float32 on 11 trees, two independent evaluations | FAIL (3 of 11 trees); disabled |
| ICM | ICM-table trees are part of the heads-up identity set (PASS) and the precision set (turn-icm: pass). `ev-ci95` is not applicable to ICM EVs (payout units). | No ICM-specific accuracy reference ran |
| Multiway | Value stability only, labelled "no uniqueness theorem". No exact multiway reference and no exact multiway exploitability. | NOT RUN (exact reference) |
| 6.5 reference-game suite (AKQ, clairvoyance, half street, push/fold; `tools/reference-games-0370m65.cjs`) | Its offline tests (independent evaluator, LP, closed forms) are in the Workbench suite. The engine convergence run of 6.5 (5.36 development build) was **not repeated on 5.37**. | NOT RUN on 5.37 |

Because 5.37 changes no training code path used by 5.36 requests (compatibility suite 70/70, `--ev` identity 15
requests), the 6.5 convergence figures still describe the same training arithmetic. They were not re-measured.

Results that ran on the full suites:
- Dev CI round 4, with all 6.6 test files:

  | platform | tests | pass | fail | cancelled | skipped |
  |---|---:|---:|---:|---:|---:|
  | Windows | 2098 | 1946 | 0 | 0 | 152 |
  | Linux | 2095 | 2042 | 0 | 0 | 53 |

  (`dev-records-0.37.0-M6.6/DEV-CI-ROUND-4.md`.) Skipped tests are not passes.
- Real 5.37 tests, q537 round 2 (release build): 39 PASS, 0 FAIL, 0 SKIPPED, including "M6.6 Q EV REAL 5.37" and "M6.6 H
  abstraction REAL 5.37" (`q537-r2/README.md`). Round 1 had 2 FAILs from a harness defect (evidence not packed), which
  was fixed (`q537-r1/README.md`).

## 9. Quality and availability in the benchmark (targets are not acceptance thresholds)

The development targets were: availability 95 %; quality approval 75 % overall and 80 / 75 / 75 / 90 % by street; median
fallback below 15 %. **None of them is met on the 134-cell sample.** These targets are not tests and are not reported as
passes.

134-cell sample (`bench-b1/README.md`):

| | B0 (6.5, 5.36) | B1 (6.6, 5.37) | target |
|---|---:|---:|---|
| produced (exact tree) | 115 / 134 (85.8 %) | 115 / 134 (85.8 %) | 95 % |
| quality-approved, all | 46 / 134 (34.3 %) | 76 / 134 (56.7 %) | 75 % |
| preflop | 6 / 71 | 31 / 71 | 80 % |
| flop | 12 / 22 | 15 / 22 | 75 % |
| turn | 12 / 20 | 14 / 20 | 75 % |
| river | 16 / 21 | 16 / 21 | 90 % |
| refused | 19 | 16 | |
| approximate-abstracted (separate, never counted as produced) | 0 | 3 | |

Details:
- No decision moved down from B0 to B1.
- The B1 refusals are:
  - 7 `hu-memory-refused` (flop);
  - 6 `solver-timeout` at 7,200 s (3 turn, 3 river);
  - 2 `no-strategy-row`;
  - 1 `strategy-not-trained`.
- The 3 `approximate-abstracted` results came from the labelled abstraction of an upstream stage (U1 to U6 levels).
  Every mapping is listed, and every recorded action stays exact.
  - Their effect on downstream ranges and strategies was NOT RUN as an accuracy measurement.
  - No accuracy is claimed for them (`docs/RESOURCE-LIMITS-AND-ABSTRACTION-0.37.0-M6.6.md` section 2).

Unseen set, 64 decisions, B1 only:
- produced 17, approved 10 (1 / 3 / 1 / 5 of 16 per street);
- 13 not run by design (more than 6 live players postflop, counted in the denominator);
- the 134-cell gain does not yet carry over to unseen decisions.

62-decision study:
- B1 approval at least matches B0 at every budget. Preflop is 0 of 5 approved at every budget in both runs.
- The B1 run was INCOMPLETE: 2 shards were stopped by the time limit. 2 entries at 100,000 and 2 at 500,000 are counted
  as not run.

Static 2,776-situation matrix: unchanged (exact 2,631, approximate 34, unsupported 111).

B1 engine: B1 ran 5.37 build `e8192df0b53af998`, not the release build `7f6da16c6019e6a4`. The two differ only in the
`resultCompatibleWith` list and documentation. This was established by comparing the sources, not by re-running B1
(`bench-b1/README.md`).

Heads-up cells refused in B0:
- On a 16 GB runner with the limit at 8,192 MiB, 2 of the 16 were measured. One fitted both layouts; one fitted only the
  compact layout: peak 8,086.1 MiB and exploitability 9.86 % after 30 iterations, so not converged and not a quality
  result.
- **14 are NOT RUN** (compact estimates 8,722.7 to 21,863.9 MiB).

(`EightMax/HU-CELLS-5.37-ROUND-2.md`.)

## 10. c1d520: analysis (FMA contraction)

The test: v520_hu, `tools/c1d520.js`, preset Ks7d2c. It checks |native_raked - js_raked| <= 2 |native_plain -
js_plain| + 1e-4 at exactly 100 iterations.

**Status: FAIL, OPEN on Windows.**
- Windows CI round 4 (run 49815438673): 933 passed, 1 failed, 113 skipped. The failure is c1d520 with the automatic
  AVX2+FMA core: raked difference 8.674472795149324e-3 against the bound (6.4495e-3 in
  `WINDOWS-REGRESSION-FIXES-5.37.md`, printed as 6.450e-3 in the CI record).
- The number was the same in rounds 2, 3 and 4.
- **The bound was not widened.**

(`EightMax/WINDOWS-CI-5.37-ROUND-4.md`.)

**Cause (established):** FMA contraction in the AVX2 object is the whole difference.
(`EightMax/WINDOWS-REGRESSION-FIXES-5.37.md` section 4.1.)

| run | core | native plain | native raked | c1d520 |
|---|---|---|---|---|
| Windows CI 5.36 / Linux host 5.37 with `EIGHTMAX_HU_CORE=avx2` / Wine auto | avx2 | 0.3783443524176976 | 0.3006263503086691 | FAIL 29/30 |
| Linux host 5.37 with `gen` / Wine with `gen` / Linux record 5.20 | gen | 0.379962948403994 | 0.31054493360792584 | PASS 30/30 (the 5.20 record: pass) |

- The Linux AVX2 run reproduces the Windows figures bit for bit, so neither Windows nor MinGW causes the failure.
- An AVX2 object compiled with `-ffp-contract=off` gives exactly the gen bits.
- On Windows CI the same check with `EIGHTMAX_HU_CORE=gen` passes (`EightMax/WINDOWS-CI-5.37-ROUND-1.md`).

**Is the AVX2 core numerically wrong? No evidence of it** (section 4.3). Method: 1,000 iterations, exact
exploitability at every iteration, an independent JS core as a third implementation.
- Final exploitability, in points:

  | game | gen | avx2 | JS |
  |---|---:|---:|---:|
  | plain | 0.011118 | 0.011146 | 0.011201 |
  | raked | 0.006108 | 0.006374 | 0.006793 |

- |gen - avx2| is the same size as |gen - JS| and |avx2 - JS| at every measured count.
- The 100-iteration bound is fragile on every core:
  - gen fails it at 10, 200, 500 and 1,000 iterations;
  - avx2 passes only at 1 and 50.
- In the raked game avx2 is below gen at 484 of the 501 iterations 500 to 1,000. This is reported, not explained. The
  raked game is not zero-sum and has no convergence guarantee.

**The compiler matters** (section 8):
- The AVX2 core is compiled without `-ffp-contract=off`. A gcc 15.2 runner build differs from 5.36 in every AVX2
  float32 case, while the gcc 13.3 build is identical.
- The release programs use the pinned toolchain (gcc 13.3 for Linux, MinGW-w64 GCC 13.2 posix for Windows). The
  heads-up identity with 5.36 holds for that toolchain only.
- Compiling the AVX2 core with `-ffp-contract=off` would make it independent of the compiler version, but it would change
  its results against 5.36 (built with GCC 13's contraction) and end the identity with 5.36, so it was not done in 5.37.

## 11. Frozen thresholds: unchanged

| Threshold (`analysis/quality.cjs` `THRESHOLDS`) | Value | Changed in 6.6? |
|---|---|---|
| `ev-ci95` half width | 2 % of the starting pot | no |
| `continuation-fallback` | fails at 0.25 or more | no |
| `range-fallback` | fails above 0.25 | no |
| `hu-exploitability` | 1 % of the starting pot | no |
| `seed-stability`, `budget-stability` | 0.05, at least 3 seeds | no |
| `value-stability` (new, reported only) | the `ev-ci95` threshold, 2 % of the pot | new check, not in the gate |
| c1d520 bound (solver test) | 2 x plain difference + 1e-4 at 100 iterations | no |

Every 6.6 test expectation change records that no acceptance threshold changed
(`docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md`). The Workbench adds `approximate-abstracted` as a new result class. It
is produced only with opt-in settings and is counted separately.

## 12. NOT RUN, open items and limitations

- The 6.5 reference-game convergence run on 5.37: NOT RUN.
- Off-path EV validation of `averageThenCurrent` on multiway trees and on earlier streets: NOT RUN (no exact reference).
- Exact multiway exploitability: NOT RUN. Multiway figures stay sampled lower bounds and value spreads.
- Variance reduction: not implemented.
- Value stability: NOT RUN for 98 of 198 planned B1 decisions. FAIL for 90.
- Heads-up identity of the shipped Windows `mwcli.exe` with 5.36: NOT RUN.
- Heads-up cells: 14 of 16 NOT RUN (memory). In B1, 6 cells ended with `solver-timeout` at 7,200 s.
- The effect of labelled abstraction on downstream strategies: NOT RUN.
- c1d520 with the automatic AVX2 core on Windows: FAIL, OPEN.
- 5.37 is released but not fully accepted.
- GPU results for 5.37: BLOCKED on CI. T round 3: PASS 21, BLOCKED 9, FAIL 0 (`EightMax/T-CI-5.37-ROUND-3.md`). The PC
  tests are NOT RUN.
- Linux full regression of the release build: 1047 tests, 1008 PASS, 0 FAIL, 39 SKIPPED
  (`validation/5.37/final-regression/README.md`). This is Linux only and does not change the Windows c1d520 FAIL.
