# EV, fallback and value stability - EightMax Test Workbench 0.37.0 Milestone 6.6 (package Q)

Design: section 3.2 of the 6.6 design (items 1 to 4). Code: `analysis/ev-two-stage-0370m66.cjs` (two-stage EV, policy choice,
fallback by action), `analysis/linked-analyzer.cjs` and `analysis/analyzer.cjs` (where the EV runs), `analysis/quality.cjs`
(`value-stability`), `tools/stability-0370m66.cjs` (the K-seed measurement), `src/solver-analysis-report-0370m65.js` and
`src/solver-analysis-ui-0370m65.js` (the rows shown). Tests: `tests/ev-two-stage-0370m66.test.cjs`, `tests/stability-0370m66.test.cjs`.

Nothing here is a claim of game-theory-optimal play: `gtoClaim` false, `accuracyVerified` false, no GTO percentage. The quality
thresholds of `analysis/quality.cjs` are FROZEN and unchanged (`ev-ci95` 2 % of the pot, `continuation-fallback` 0.25, 3 seeds).

## 1. Two-stage EV (design 3.2 item 1)

### 1.1 What the engine estimates

`mwcli --ev` (sampled) estimates, for the hero hand h at the decision, the EV of every action a under the continuation policy
(section 2) by Monte Carlo with N samples drawn in blocks of 256 (common random numbers: every sample evaluates all actions on the
same cards). For each action it prints the sample mean, its standard error s_a / sqrt(N) and a 95 % interval
[mean - z s_a / sqrt(N), mean + z s_a / sqrt(N)]. `ev-ci95` (`analysis/quality.cjs checkEvCi95`, unchanged) takes the largest half
width over the actions, h = max_a z s_a / sqrt(N), and passes when h <= t = 0.02 x pot (pot = the starting pot of the solved tree, bb).

### 1.2 Sizing the second run

For a fixed continuation policy s_a does not depend on N, so h(N) = h1 sqrt(N1 / N), and the N at which h = t is
N1 (h1 / t)^2. The Workbench asks for

    N2 = ceil( N1 x (h1 / t)^2 x 1.2 )        (MARGIN 1.2, the design's value)

so the predicted half width is t / sqrt(1.2) = 0.913 t. The margin covers two estimation errors: s_a of stage 1 is an estimate (for
roughly normal payoffs its relative standard error is about 1 / sqrt(2 N1), 1.6 % at N1 = 2,000; heavier tails make it larger), and
h2 of stage 2 is again an estimate. The margin is not a guarantee: a stage 2 whose measured half width is still above t simply FAILS
`ev-ci95` (its own measurement is judged). The measured h2 is itself an estimate, so a stage 2 whose TRUE half width is slightly above
t can still measure h2 <= t and PASS; that is the same property as the one-run 6.5 gate (any measured interval), not something the
two-stage rule adds or removes.

Caps (if N2 is above the cap there is NO second run, `ev-ci95` stays the stage-1 FAIL and records the needed N2, the cap and what
capped it; warning `ev-samples-capped`):

- engine maximum: `capabilities.features.evMaxSamples` (or `limits.evMaxSamples`); an engine that lists neither is treated as
  5.35 / 5.36, whose `action_ev.hpp` accepts at most 2,000,000 samples. The 5.37 build `2c03b20574616669` lists 64,000,000.
- time: `evTwoStage.timeBudgetMs` (default 600,000 ms = the 6.5 EV time limit; 1,000 .. 3,600,000), and never more than the analysis
  time that remains minus 5 s. From stage 1: work time W1 (`deadline.phasesMs.workEnd - workBegin`, printed by the engine) and wall time
  T1 (measured around the process), overhead O = T1 - W1, per-sample time p = W1 / N1; the time cap is
  floor((budget / 1.25 - O) / p). Without a printed work time the whole wall time counts as sampling (conservative).
- The second request's `timeLimitMs` is the configured budget (not the remaining time), so its bytes do not depend on how long the
  analysis took; the bridge timeout still stops it when the analysis time runs out (then it is recorded as failed).

### 1.3 Why the runs are never pooled (no optional-stopping bias)

Let X1 be the stage-1 estimate (N1 samples), and let the stopping rule decide from X1's data whether to run stage 2 and with how many
samples N2 = f(data of stage 1). Stage 2 draws N2 NEW samples from block streams that start at other generator states than stage 1's
(1.4). Treating those streams as independent of stage 1's (the modelling assumption of every Monte Carlo interval of the engine, see
1.4 for what it rests on), conditional on stage 1 (hence on N2) the stage-2 samples have the same law as always, and X2 is a
fixed-size sample mean. Its interval therefore
has its nominal coverage conditionally on N2, and so unconditionally:

    P(EV in CI2) = E[ P(EV in CI2 | N2) ] = E[ 0.95 (nominal) ] = 0.95.

Pooling (one estimate from the N1 + N2 samples) would not have this property: whether and how much to continue depends on the first
part's own error (a stage 1 that happened to be wide gets diluted, one that happened to look narrow stops), which is the classic
optional-stopping effect on both the mean and the stated interval. The Workbench judges stage 2 ALONE (`ev-ci95` and
`continuation-fallback` from its output, its EVs shown), records both runs (`coverage.quality.evRuns`, `reproducibility.evRuns`,
`judged` flags) and `pooled: false`. A stage 2 that fails or does not complete is recorded and stage 1's FAIL stands (warning
`ev-second-run-failed`): only a completed, independent stage 2 can turn the FAIL into a PASS.

The shown EVs are stage 2's when it ran. Because stage 2 is independent of stage 1, selecting "run stage 2 only when stage 1 failed"
does not bias stage 2's mean either: the selection is a function of stage-1 data only.

### 1.4 Seeds and random streams (distinct starts; shifted windows can overlap)

`mwcli --ev` (5.35 to 5.37, `action_ev.hpp`, `mw_es.hpp`) seeds hand h with seedA = D(seed, h, 0), seedB = D(seed, h, 1) and block b
with D(seedA, b, 2) and D(seedB, b, 3), where D(x, i, d) = x XOR P(i) XOR Q(d) with P(i) = (i + 1) x 0x9e3779b1 and
Q(d) = (d + 1) x 0x85ebca6b (32-bit). So every block stream of a run is seed XOR P(h) XOR P(b) XOR c_r with a constant c_r per role
r (c_0 = Q(0) XOR Q(2), c_1 = Q(1) XOR Q(3)). Two runs of the same hand with seeds s1 and s2 share a stream exactly when

    s1 XOR s2 XOR c_r1 XOR c_r2 = P(b1) XOR P(b2)    for some blocks b1 < B1, b2 < B2 and roles r1, r2.

`secondSeed` takes the first s2 = s1 + k (k = 1, 2, ..., at most 1,000) for which no such pair exists (checked exhaustively over all
blocks of both runs: a set of the larger run's P(b), one lookup per block of the smaller run and role pair). So no block stream of
stage 2 STARTS at the state where a stream of stage 1 starts. If no k <= 1,000 qualifies, s1 + 1 is used, `streamsDisjoint` is false
and the warning `ev-second-seed-shared` is emitted (not observed). For the 6.5 seed 7 this gave s2 = 8 in every run of section 5
(`tests/ev-two-stage-0370m66.test.cjs` checks N2 = 87,292 and a constructed collision s2 = 7 XOR P(0) XOR P(1)).

Distinct starts are NOT full independence. The EV generator (`struct Rng`, `mw.cpp`) is the 32-bit Weyl sequence
state <- state + 0x6d2b79f5 (mod 2^32) with a hashed output, so every stream walks the SAME cycle of 2^32 states
(`streams511.hpp`). A stream that starts at x draws the states x + c, x + 2c, ...; with c^-1 = 0x6d2b79f5^-1 mod 2^32, two streams
starting at x and y are d = min(k, 2^32 - k) steps apart, k = (y - x) c^-1 mod 2^32, and share all but d of their numbers when each
draws more than d. The Workbench cannot bound the numbers one 256-sample block draws (opponent hands by rejection sampling, board cards,
the sampled continuation actions), so it does not choose s2 to keep all starts L steps apart (for the default sizes that is not
possible either: for N1 = 200,000 and N2 = 1,329,320 there are 16,243,704 stream pairs, and 12 of them are within 1,000 steps for the
chosen s2, an expected count of about 2 x 1,000 x 16.2 M / 2^32 = 7.6 for any s2). Instead it COUNTS them:
`streamOverlap` (exact: the cycle positions k of all block starts of both runs, sorted, swept) records in
`coverage.quality.evTwoStage.streamOverlap` the pairs of streams of different runs within L = 1,000 / 10,000 / 100,000 steps, the equal
starts, the smallest distance, and the same counts inside each run. Measured (hand index 0, seed 7, `tests/ev-two-stage-0370m66.test.cjs`):

| first -> second samples | stream pairs across the runs | within 1,000 / 10,000 / 100,000 steps |
|---|---:|---|
| 200,000 -> 1,329,320 | 16,243,704 | 12 / 86 / 721 |
| 2,000 -> 1,329,320 | 166,176 | 0 / 2 / 4 |

The same overlap exists INSIDE one run (its blocks are not strictly independent either; e.g. 2,452 and 2,600 pairs within 100,000
steps inside the two runs of the preflop decision of section 5, almost all inside its 1.33 M-sample second run), so it is a property of the engine's 5.10-era EV generator that every interval of
`--ev` shares; the stage-2 interval is no worse than any one-run interval. A few overlapping pairs among millions change the estimate
negligibly in practice, but the statement is "independent up to the counted window overlaps", not "independent by construction".

Seeds of the value-stability tool (section 4): the EV seed of stability seed s is a 32-bit mix of s (`evSeedOf`), not s + 1,000,003:
with consecutive EV seeds, stage 2 of seed s (s1 + 1) reused exactly the first-run streams of seed s + 1. The tool records every EV
run of every seed (both stages) and counts equal starts and window overlaps across all of them (`decisions[].evStreams`); the test
checks that for K = 10 seeds the 2K EV seeds are more than 1,000 apart and that the 6 EV runs of the default seeds 1, 2, 3 have no
equal starts (first stage 2,000 / 20,000 / 200,000, second stage 87,292 / 1,329,320 samples). For other seeds and sizes equal starts
are possible (probability about (2 B1)(2 B2) / 2^32 per pair of runs with B blocks), and then they are counted and named in the
value-stability detail, not hidden.

### 1.5 Decisions recorded (`coverage.quality.evTwoStage.decision`)

| decision | when | judged run |
|---|---|---|
| `notNeeded` | stage 1 passed `ev-ci95` | first |
| `notApplicable` | no measured FAIL: exact EV, EV not in bb (ICM), no EV, refused | first (or none) |
| `incomplete` | stage 1 did not complete | first (FAIL) |
| `disabled` | `evTwoStage: false` (the 6.5 behaviour, an option) | first |
| `capped` | N2 above the engine maximum or the time cap | first (FAIL with the needed N2) |
| `secondRun` | stage 2 completed | second, alone |
| `secondFailed` | stage 2 failed or ended partial | first (FAIL stands) |

Defaults: the linked analyzer (and so the service and the panel) uses two-stage EV with the 600 s budget. The 6.4 analyzer request
keeps its 6.5 keys unless `evTwoStage` / `evPolicy` is given. The 6.5 study tools (`tools/solver-coverage-0370m65.cjs`,
`tools/decisions62-0370m65.cjs`) keep the 6.5 one-run EV with policy average unless `--ev-two-stage` / `--ev-policy` is given (the
baseline B0 is measured at 6.5 settings). The EV run times, the time cap derived from them and the EV output hashes are measurements:
`src/solver-analysis-result.js canonical(..., {stable: true})` leaves them out, so two identical analyses give the identical stable result.
A decision capped by TIME depends on the measured speed and is not reproducible on another machine; it is labelled `capBy: time-budget`.
The "identical stable result" holds for decisions that are not capped by time: for a time-capped decision the cap and the needed
samples also appear in text that the stable form keeps (the warning `ev-samples-capped`, `checks[].method`), and the stable form also
leaves out the engine-maximum cap (deterministic) together with the time cap. With no analysis time left for a second run (remaining
time minus 5 s <= 0) the decision is `capped` with `capBy: time-budget` and cap 0.

The 6.4 analyzer: the REQUEST bytes and stable hashes of a 6.5 request are unchanged unless `evTwoStage` / `evPolicy` is given, but its
RESULT gains the 6.6 fields in every case (`coverage.quality.evPolicy`, `evCoverage`, `maxCurrentShare`, `fallbackByAction`,
`currentContinuation`, and `actions[].averageShare` / `currentShare`).

## 2. EV policy (design 3.2 item 2)

Policies of `--ev` (`action_ev.hpp`):

- `average` (5.35 / 5.36, the 6.5 behaviour): every seat follows its normalized stored average strategy; where a row is missing or its
  average sums are all 0 the fallback policy (uniform over the legal actions) is used.
- `averageThenCurrent` (5.37): the normalized average where its sums are positive; else, where the row exists and holds trained
  regrets (some regret != 0), the regret-matched CURRENT strategy (uniform where every regret is <= 0, as in training); else the
  fallback policy. Rationale (5.37 policy note): below an action a seat never takes, its own reach is 0, so the average there is 0/0,
  while external-sampling MCCFR still trains its regrets weighted by the opponents' reach; the current strategy is the trained
  response there, the uniform fallback is not.

This changes the evaluated continuation profile, so EVs under the two policies differ in general (measured: the same 3-way flop
decision, first-stage half width 0.99779 bb under `averageThenCurrent` vs 1.00113 bb under `average`; section 5). It is labelled in
every result (`coverage.quality.evPolicy`: used, requested, source, label, the engine's list).

Choice: `evPolicy` `auto` (default) = `averageThenCurrent` when the engine lists it in `capabilities.features.evPolicies`, else
`average` as in 6.5, labelled "the engine does not list averageThenCurrent - the 6.5 behaviour". An explicit `averageThenCurrent` on
an engine that does not list it is REFUSED with `engine-feature-missing` before anything is trained (it is never emulated).

Checks: `continuation-fallback` stays on the engine's FALLBACK share (`coverage.maxActionFallbackShare`) with the frozen 0.25. What
counts as fallback depends on the policy:

- `average`: row missing, or no positive average sum (whatever the regrets);
- `averageThenCurrent`: row missing, or no positive average sum AND all regrets exactly 0.

So under `averageThenCurrent` the check measures a strictly smaller set (rows with trained regrets but no average move to "current"):
measured 0.484 -> 0.4535 (preflop) and 0.2025 -> 0.165 (flop) in section 5. The design allows this (3.1: the policy is used only where
validated not worse than the fallback), but a 6.6 `averageThenCurrent` fallback share is NOT comparable with 6.5 figures (policy
`average`); the report text says so. The current-strategy share is a REPORTED, non-gating figure
(`coverage.quality.currentContinuation`: the largest action share and the hero node share that passed through a current-strategy row
and no fallback).

## 3. Fallback by action (design 3.2 item 4)

For each action a of the hero decision, `--ev` splits the action's terminal probability mass by the most substituted policy on its
path (fallback before current before average): fallbackShare_a + currentShare_a + averageShare_a = 1 (5.37, `averageThenCurrent`).
Under `average` the engine prints only fallbackShare_a; then currentShare_a = 0 and averageShare_a = 1 - fallbackShare_a (every path
used a fallback or only average rows; labelled "derived"). `coverage.quality.fallbackByAction` lists per action

    frequency f_a, fallbackShare_a, currentShare_a, averageShare_a, contribution_a = f_a x fallbackShare_a,

and nodeFallbackShare = sum_a contribution_a: the share of the hero hand's mixed-strategy EV mass (at this decision, under its own
frequencies) that went through a fallback; likewise nodeCurrentShare. The rows come from the JUDGED EV run (`evRun`). Heads-up DCFR
results carry `fallbackByAction.notApplicable` (the DCFR solution has a row for every combo of its tree). Shown in the panel
(`sa66-fallback-by-action`, `sa66-ev-runs`) and the offline HTML report ("Fallback by action", "EV runs"); both use the same row
builders (`fallbackByActionRows`, `evRunRows`).

## 4. Value stability (design 3.2 item 3) and what it can and cannot show

`value-stability` (`analysis/quality.cjs checkValueStability`, in `REPORTED_CHECKS`: `classify` never counts it, the gate stays as
in 6.5). Over K >= 3 independent seeds (training action seed, training deal stream and EV seed all different:
`tools/stability-0370m66.cjs seedOptions`) it takes, per series x_1..x_K,

- the node value of the hero hand, v_k = sum_a f_a,k x EV_a,k (bb), and
- the EV of every action whose mean frequency over the seeds is >= 0.05,

and the Student-t 95 % PREDICTION half width of one more run, t_0.975(K - 1) x sd x sqrt(1 + 1/K) (sd with K - 1 in the denominator).
The check passes when the largest half width is <= 2 % of the pot, the frozen EV threshold. A prediction interval (not the interval
of the mean) is used because the question is how far ONE analysis may land from another.

Uniqueness - a correction to the design text. The design says that in two-player zero-sum games "these values are unique across
equilibria even when strategies are not". That holds for the GAME value (the minimax theorem), not for per-hand node values or action
EVs in general. Counterexample (one decision of player 2, chance deals player 1 hand h1 or h2 with probability 1/2, player 1 has no
choice): payoffs to player 1 are (h1, A) = +1, (h1, B) = -1, (h2, A) = -1, (h2, B) = +1. Player 2 cannot see the hand, so every mix
y = P(A) gives player 1 the value 1/2 (2y - 1) + 1/2 (1 - 2y) = 0: every y is an equilibrium strategy, the game value 0 is unique, but
the per-hand value v(h1) = 2y - 1 takes every value in [-1, 1]. (In this example player 2's indifference makes the per-hand values
of player 1 free; in poker trees the same happens wherever a player is indifferent between actions that treat the opponent's hands
differently.) Per-hand values ARE pinned down in special cases (e.g. when the opponent's equilibrium strategy at the relevant
information sets is unique), not in general. Consequences:

- two-player decisions with chip payoffs and no rake are labelled "two players, zero-sum: the game value is unique; per-hand node
  values and action EVs are equal across equilibria only in special cases - a spread measures non-convergence OR several equilibria;
  stability, not accuracy";
- two-player decisions with rake (the rake leaves the table) or ICM payoffs are not chip zero-sum, and the game-value uniqueness is not
  claimed: "two players, not established as chip zero-sum (payoff ..., rake ...): no uniqueness theorem; stability, not accuracy"
  (also when the caller gives no payoff / rake; `detail.zeroSum`). The tool takes payoff and rake from the matrix cell;
- multiway decisions are labelled "multiway: no uniqueness theorem; stability, not accuracy";
- a PASS means only that independent runs agree within 2 % of the pot; it is not a distance to an equilibrium.

Scope: the node value and the action EVs are those of the RECORDED hero hand (the hand the `--ev` query of the analysis evaluates),
not of the whole hero range; the design's "node VALUE per hero hand" is measured for that one hand per decision.

Heads-up DCFR route: DCFR itself has no random seed, but with `rootRanges` `linked` (the default) its root ranges come from the SEEDED
upstream stages (the preflop MCCFR stage at least; `analysis/linked-analyzer.cjs`, the seed and deal stream reach every stage through
the translator options). The tool varies those per seed, so the K DCFR solves start from different ranges and their value spread
measures the seeded upstream stages (it is computed and reported like any other). The spread is 0 by construction only with given
or uniform root ranges (no seeded stage). Each row records `rootRanges` and the number of linked stages; the tool also reports the
DCFR exploitability per run and its maximum (exact best response within the tree, for the ranges of that run), the convergence
measure of the DCFR stage itself. The 6.5 `seed-stability` (max - min action frequency over seeds) is reported next to it for comparison.

Running it: `node tools/stability-0370m66.cjs --out OUT.json --ids <cells> [--seeds 1,2,3] [--budget N] [--threads 1]`. Each decision
costs K full linked analyses (minutes to hours): these runs belong on CI or a dedicated machine (the package B benchmark jobs), not
on the shared development machine.

## 5. Measured (5.37, short real check)

Build `2c03b20574616669` (em537 commit `f1f6370`, built 1.5 min after it; the tree differs from the commit only in `.md` files;
`mwcli` SHA-256 `c5c38e39...2490`, a scratch copy), 2 threads, 20,000 deals per stage, 2,000 first-stage samples, seed 7, time budget
120 s. Files: `evidence/0.37.0-m66/ev-two-stage/real537-first-in-CO-<action>-<policy>.json` (script `real537.cjs.txt`). The first
version of this table was measured with the uncommitted work-in-progress build `a60dd121cc04c9f3` (SHA-256 `89e00ce7...9d32`); the
re-run on the committed build gave the same numbers in every cell below (h1, N2, h2, shares). The records now also carry
`streamOverlap`: no equal starts; stream pairs within 1,000 / 10,000 / 100,000 steps across the two runs 0 / 1 / 6 (preflop, hand 916)
and 0 / 0 / 1 (flop, hand 436).

| decision | policy | stage 1 h1 (bb) | t (bb) | N2 | stage 2 h2 (bb) | ev-ci95 (judged) | fallback share max (1 / 2) | current share max (1 / 2) |
|---|---|---:|---:|---:|---:|---|---|---|
| first-in-CO action 8 (flop, 3-way) | averageThenCurrent | 0.99779 | 0.166 | 86,711 | 0.15181 | PASS | 0.165 / 0.1727 | 0.040 / 0.0395 |
| first-in-CO action 8 (flop, 3-way) | average | 1.00113 | 0.166 | 87,292 | 0.15083 | PASS | 0.2025 / 0.2134 | - |
| first-in-CO action 4 (preflop) | averageThenCurrent | 1.08260 | 0.046 | 1,329,320 | 0.04217 | PASS | 0.4535 / 0.4518 | 0.038 / 0.0391 |
| first-in-CO action 4 (preflop) | average | 1.09885 | 0.046 | 1,369,540 | 0.04209 | PASS | 0.484 / 0.4906 | - |

The predicted half widths t / sqrt(1.2) are 0.15154 bb and 0.04199 bb; the measured ones are within 0.5 % of them (-0.47 % to +0.42 %). On these four runs
`averageThenCurrent` moved 0.03 to 0.04 of the largest action fallback share to current-strategy rows; the preflop decision still
fails `continuation-fallback` (0.45 > 0.25) under both policies, so its quality class stays `insufficiently-trained` (the result
class is `approximate` only because the script records with `qualityGate: 'record'`; the default gate `enforce` withholds it). Four runs of one scenario: an
illustration of the mechanics, not a benchmark (the benchmark is package B).
