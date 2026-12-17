# EightMax Test Workbench 0.37.0, Milestone 6.6: investigation of unsuccessful decisions and regressions

## Summary

This report looks at what did not succeed in Milestone 6.6 and in EightMax 5.37, and why. It covers three areas:

1. **Unsuccessful decisions in the benchmarks.** Every class of decision that was refused, or produced but not
   quality-approved, with counts and the cause given in the records.
2. **The 18 Windows regression failures of EightMax 5.36.** What each one was, how 5.37 fixed it, and what is still open.
3. **The Milestone 6.6 P1 defects.** The launcher, the timeout race, the solver-pool race and hang, and the review of
   skipped tests.

Every number comes from a record named next to it. Record paths are relative to this repository unless a branch is named.
Records of the Workbench 6.6 tree are named as `docs/...` (Workbench 6.6 tree). Records of EightMax 5.37 are named as
"branch eightmax-5.37, EightMax/...".

Main findings:

| area | result | source |
|---|---|---|
| 134 cells, B1 (6.6 with 5.37) | 115 produced, 76 quality-approved, 16 refused, 3 approximate-abstracted | `dev-records-0.37.0-M6.6/bench-b1/BENCH-REPORT.md` |
| B1, produced but not approved | 39 cells. All 39 fail `continuation-fallback`; 2 of them also fail `ev-ci95` | per-cell table "134 cells B1", same file |
| B1 refusals | `hu-memory-refused` 7, `solver-timeout` 6, `no-strategy-row` 2, `strategy-not-trained` 1 | same file |
| unseen set (64), B1 | 17 produced, 10 approved, 34 refused, 13 NOT RUN by design | same file |
| 18 Windows failures of 5.36 | 17 PASS on Windows CI round 1; c1d520 FAIL, still OPEN in round 4 | branch eightmax-5.37, EightMax/WINDOWS-CI-5.37-ROUND-1.md and -ROUND-4.md |
| 6.6 P1 defects | launcher, timeout race and solver-pool race fixed with product changes; some Windows checks NOT RUN | `docs/SOLVER-POOL-TIMEOUT-0.37.0-M6.6.md`, `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md`, `docs/ENGINES-0.37.0-M6.6.md` (Workbench 6.6 tree) |

**No tolerance, threshold or bound was raised to get a pass** (section 6). The c1d520 failure stays a FAIL. The 95 % /
75 % / 15 % figures in this report are development targets, not acceptance thresholds. A missed target is reported as
missed. No result here is a measure of GTO accuracy, and no GTO accuracy percentage is claimed or implied
(`gtoClaim` false, `accuracyVerified` false in every benchmark report).

## 1. Classes of an unsuccessful decision

The benchmark tool counts each planned decision in exactly one class (`dev-records-0.37.0-M6.6/bench-b1/BENCH-REPORT.md`,
header):

| class | meaning |
|---|---|
| quality-approved | a strategy on the exact tree, and every quality check passed |
| produced | a strategy on the exact tree; includes quality-approved |
| approximate-abstracted | solved only on an explicitly abstracted tree; counted separately, **never** as produced |
| refused | no strategy; the record gives a refusal code |
| not run | the decision was not attempted; the record gives the reason |

"Produced but not approved" means the strategy exists but at least one quality check failed, so the default quality gate
withholds it. The two gating checks that failed in these runs use frozen thresholds (`docs/EV-AND-FALLBACK-0.37.0-M6.6.md`,
Workbench 6.6 tree, header): `ev-ci95` (largest 95 % EV half width at most 2 % of the pot) and `continuation-fallback`
(largest action fallback share below 0.25). Neither threshold changed in 6.6.

The refusal codes, as the analyzer code of the Workbench 6.6 tree states them:

| code | what the analyzer says |
|---|---|
| `no-strategy-row` | the hero hand has no stored strategy at this node after the deal budget (`analysis/analyzer.cjs`) |
| `strategy-not-trained` | the stored average strategy of the hero hand is exactly uniform (`analysis/analyzer.cjs`) |
| `insufficiently-trained` | the quality checks failed (or the hero node was not visited, the row was not found, or a range had no mass), so no recommendation is shown (`analysis/linked-analyzer.cjs`) |
| `solver-training-incomplete` | "mwcli reached its table limit before the requested deals" (`analysis/mwcli-bridge.cjs`, code `incomplete`) |
| `hu-memory-refused` | the heads-up tree does not fit the memory limit; where labelled abstraction is turned on, no abstraction level fits either (`docs/RESOURCE-LIMITS-AND-ABSTRACTION-0.37.0-M6.6.md`, section 2) |
| `solver-timeout` | the heads-up solve reached its time limit; a labelled refusal, never a silent partial result (same document, section 1) |
| `unsupported-players` | more than 6 live seats at a postflop street (`analysis/linked-analyzer.cjs`) |

## 2. The 134-cell sample

Source for this section: `dev-records-0.37.0-M6.6/bench-b1/BENCH-REPORT.md` and `dev-records-0.37.0-M6.6/bench-b1/README.md`.

### 2.1 Overview

| | B0 (6.5 settings, 5.36 `7f8469d8a33cab7f`) | B1 (6.6 settings, 5.37 `e8192df0b53af998`) | target |
|---|---:|---:|---|
| produced (exact tree) | 115 / 134 (85.8 %) | 115 / 134 (85.8 %) | >= 95 %: **missed** |
| quality-approved | 46 / 134 (34.3 %) | 76 / 134 (56.7 %) | >= 75 %: **missed** |
| preflop / flop / turn / river approved | 6/71, 12/22, 12/20, 16/21 | 31/71, 15/22, 14/20, 16/21 | 80/75/75/90 %: **missed on every street** |
| produced but not approved | 69 | 39 | |
| refused | 19 | 16 | |
| approximate-abstracted | 0 | 3 | counted apart |
| median continuation-fallback share (81 decisions) | 36.1 % (policy `average`) | 23.9 % (policy `averageThenCurrent`) | < 15 %: **missed** (the two figures use different EV policies and are not strictly comparable; section 2.2) |

B1 ran on the 5.37 build `e8192df0b53af998`, not on the release build `7f6da16c6019e6a4`. The B1 README states that the
solver code of the two builds is the same, established by comparing the source, not by running B1 again on the release build.

No decision moved down from B0 to B1: 30 moved from produced to quality-approved, 46 stayed approved, 39 stayed produced,
16 stayed refused, 3 moved from refused to approximate-abstracted.

### 2.2 Produced but not approved (39 cells in B1)

Counted from the per-cell table "134 cells B1" (one row per cell). A cell can fail more than one check.

| failed checks | B0 cells | B1 cells | B1 streets |
|---|---:|---:|---|
| `continuation-fallback` only | 5 | 37 | preflop 35, turn 2 (both 3-way turn decisions) |
| `continuation-fallback` and `ev-ci95` | 48 | 2 | preflop 2 |
| `ev-ci95` only | 16 | 0 | |
| **total** | **69** | **39** | preflop 37, turn 2 |
| of which fail `continuation-fallback` | 53 | 39 | |
| of which fail `ev-ci95` | 64 | 2 | |

The B0 totals (53 and 64) agree with `dev-records-0.37.0-M6.6/b0/README.md` ("ev-ci95 64, continuation-fallback 53").

**Cause of the EV confidence failures (ev-ci95).** In B0 most failures were EV intervals that were too wide at the one EV run
of 6.5. In 6.6 a second, independent EV run is sized from the first (`docs/EV-AND-FALLBACK-0.37.0-M6.6.md`, section 1.2) and
judged alone. `ev-ci95` failures fell from 64 in B0 to 2 in B1. The 2 that remain are the 100 BB cash cells facing a 4-bet:

| cell | EV half width / threshold (bb) | two-stage decision | continuation fallback |
|---|---|---|---:|
| `C:c8:100bb:facing-4bet` | 0.374839 / 0.03 | `capped` (no second run) | 0.993 |
| `C:c6:100bb:facing-4bet` | 0.366587 / 0.03 | `capped` (no second run) | 0.967 |

A capped decision means the needed second run was above a cap, so the first-run FAIL stands. The caps are the engine
maximum or the EV time budget (same document, section 1.2). With the sizing rule of that section,
N2 = N1 x (h1 / t)^2 x 1.2, these two cells would need about 37.5 million and 35.8 million samples (my arithmetic from
the table values, N1 = 200,000). Both numbers are below the 5.37 engine maximum of 64,000,000, so by the documented rule
the cap here was the time budget. The report row does not name the cap, so this is an inference, not a recorded fact. In
both cells the largest action fallback share (0.993 and 0.967) is on the `call` action, which the hero plays with frequency 0
in these rows. The actions the hero does play differ: in `C:c8:100bb:facing-4bet` all-in (frequency 1) has a fallback share
of 0.016; in `C:c6:100bb:facing-4bet` the two raises (frequency 0.413 each) have 0.752 and 0.799 (per-cell table, column
"fallback by action").

**Cause of the continuation-fallback failures.** The check measures how much of an action's EV path used the fallback
policy (uniform over legal actions) because a row was missing or had no trained values. In B1:

- all 39 cells fail it; the largest action fallback share ranges from 0.253 to 0.993, median 0.377, and 11 of the 39 are at
  0.5 or above (my count from the per-cell table);
- 37 of the 39 are preflop. They are mainly big-blind decisions facing an open, first-in decisions from early positions, and
  decisions facing a 3-bet or 4-bet. The per-cell table gives no cause for each cell. The 6.6 reconnaissance names two
  mechanisms that leave a row without a usable average: the information set was never visited (the postflop key space of the
  preflop tree is never saturated), or it was visited but lies below an action the hero never plays, which gets zero average
  weight; more deals do not change the second case (`dev-records-0.37.0-M6.6/recon/quality.md`, section 3);
- B1 uses the 5.37 EV policy `averageThenCurrent`. It uses the regret-matched current strategy where a row has trained
  regrets but no average, so it counts a strictly smaller set as fallback than the 6.5 policy `average`
  (`docs/EV-AND-FALLBACK-0.37.0-M6.6.md`, section 2). The B1 fallback shares are therefore **not comparable** with the
  6.5 figures. The same document measured the effect on one preflop decision: 0.484 under `average`, 0.4535 under
  `averageThenCurrent` (section 5), still above 0.25.

The 0.25 limit was not raised. The fallback is now what blocks approval, mainly preflop.

### 2.3 Refusals (16 cells in B1)

| refusal | B0 | B1 | B1 cells |
|---|---:|---:|---|
| `hu-memory-refused` | 16 (flop 7, turn 4, river 5) | 7 (all flop) | `B:c6:100bb:flop:limped:facing-bet`, `B:c8:100bb:flop:single-raised:first`, `B:c8:100bb:flop:3bet:facing-bet`, `B:c8:100bb:flop:limped:facing-bet`, `B:t6:25bb:flop:limped:facing-bet`, `C:c8:100bb:rake:flop-facing-bet`, `B:c6:100bb:flop:single-raised:first` |
| `solver-timeout` | 0 | 6 (turn 3, river 3) | `B:c6:100bb:turn:limped:first`, `B:c6:100bb:river:limped:facing-bet`, `B:c8:100bb:turn:single-raised:facing-bet`, `B:c8:100bb:turn:limped:first`, `B:c8:100bb:river:single-raised:first`, `B:c8:100bb:river:limped:facing-bet` |
| `no-strategy-row` | 2 | 2 | `C:t6:25bb:facing-3bet`, `C:t8:25bb:facing-3bet` |
| `strategy-not-trained` | 1 | 1 | `C:t8:25bb:facing-4bet` |
| **total** | **19** | **16** | |
| approximate-abstracted (not a refusal, not produced) | 0 | 3 | `B:c6:100bb:turn:single-raised:facing-bet`, `B:c6:100bb:river:single-raised:first`, `B:t8:25bb:river:limped:facing-bet` |

**hu-memory-refused (7).** These are heads-up flop decisions whose own tree does not fit. The B1 request runs the cells with
`--hu-mem 6000` and `--abstract-upstream` (`dev-records-0.37.0-M6.6/bench-b1/m66-bench-request.json`, set `cov134-b1`). The
`--abstract-upstream` setting abstracts only an intermediate stage, such as the turn stage of a river decision. The final
stage (the decision's own street) is changed only by a second setting (`abstractLaterStreetsWhenOverMemory`), which is off; even
when on, it abstracts only the streets after the decision street and keeps the decision street exact
(`docs/RESOURCE-LIMITS-AND-ABSTRACTION-0.37.0-M6.6.md`, section 2). So a flop decision whose own tree does not fit is
still refused. Separate evidence on how large these trees are: of the 16 heads-up cells that B0 refused, measured on a 16 GB
runner at the 8,192 MiB maximum, 14 need a compact-layout estimate of 8,722.7 to 21,863.9 MiB and were NOT RUN
(branch eightmax-5.37, EightMax/HU-CELLS-5.37-ROUND-2.md). The B1 rows of the 7 refusals end after 32 to 76 s, before any
solve.

**solver-timeout (6).** These cells started in B1 and were stopped at the per-cell limit `--timeout-s 7200`. The six rows
record 7,200.1 to 7,200.6 s. On the hosted runner these solves need more than 2 hours. The 6.6 time model has open items that
bear on this: the CI-sweep terms were not re-measured on the final build, and trees of 2 to 8 GB were never measured
(`docs/RESOURCE-LIMITS-AND-ABSTRACTION-0.37.0-M6.6.md`, sections 1 and 4).

**approximate-abstracted (3).** Solved on an abstracted upstream tree and labelled as such. They are not counted as
produced, and their quality is not claimed.

**no-strategy-row (2) and strategy-not-trained (1).** Preflop decisions facing a 3-bet or 4-bet at 25 BB, unchanged from
B0. The stored preflop strategy has no row for the hero hand, or only the uniform starting values.

**Discrepancy found.** The B1 README says that "the larger memory limit lets 9 of the 16 heads-up cells start". The B1
request passes `--hu-mem 6000` for `cov134-b1`, which is the 6.5 limit that the same README gives for B0. The records read
for this report do not confirm a larger memory limit in B1. The labelled upstream abstraction (`--abstract-upstream`)
matches what happened to the 9 cells better: 3 are approximate-abstracted and 6 reached the time limit. This needs a
correction or an explanation in the B1 README and in
`EightMax-0.37.0-Milestone-6.6-Coverage-Before-After.md`, section 3.5.

## 3. The unseen validation set and the 62-decision study

### 3.1 Unseen set (64 decisions, B1)

Source: `dev-records-0.37.0-M6.6/bench-b1/BENCH-REPORT.md`, section "unseen B1"; B0 from
`dev-records-0.37.0-M6.6/b0-unseen/BENCH-REPORT.md`.

| class | B0 | B1 |
|---|---:|---:|
| quality-approved | 6 | 10 |
| produced but not approved | 11 | 7 |
| refused | 34 | 34 |
| NOT RUN by design (postflop with 7 or 8 live players) | 13 | 13 |
| median continuation-fallback share (35 decisions) | 41.7 % (policy `average`; `dev-records-0.37.0-M6.6/b0-unseen/README.md`) | 13.6 % (policy `averageThenCurrent`; not strictly comparable) |

Produced but not approved (my count from the per-cell tables):

| | B0 | B1 |
|---|---:|---:|
| fail `continuation-fallback` | 10 | 7 (all preflop) |
| fail `ev-ci95` | 8 | 1 (`U66:c6:preflop:01`, 1.346779 / 0.03 bb, `capped`) |

Six of the 7 B1 cells have a fallback share of 0.928 to 1.0. That means the hero line runs almost entirely through
untrained rows.

Refusals, B1 (the same 34 in B0):

| refusal | count | streets |
|---|---:|---|
| `insufficiently-trained` | 22 | flop 5, turn 12, river 5 |
| `no-strategy-row` | 5 | preflop |
| `strategy-not-trained` | 3 | preflop |
| `solver-training-incomplete` | 2 | flop 1 (`U66:c6:flop:01`, 6 live), river 1 (`U66:c6:river:01`, 3 live) |
| `unsupported-players` | 2 | turn 1 (`U66:t8:turn:07`), river 1 (`U66:c8:river:01`) |

Causes:

- `insufficiently-trained` is the linked analyzer's refusal when quality checks fail on a multiway postflop decision. The
  strategy is withheld under the default gate.
- The preflop refusals: the unseen preflop decisions mostly fall outside the trained strategy rows
  (`dev-records-0.37.0-M6.6/bench-b1/README.md`).
- The 2 `unsupported-players` refusals have 5 live players at the decision. The analyzer refuses a postflop street with more
  than 6 live seats. Which street of the linked chain exceeded 6 is not in the per-cell table and is not established here.
- The set has a source bias. The recorder's players check whenever they can, so postflop decisions are almost all limped
  multiway pots, and the set holds no heads-up postflop decision (`docs/BENCHMARKS-0.37.0-M6.6.md`, section 3.4, Workbench 6.6
  tree).

The B1 README lists only 22 / 5 / 3 of these refusals. The other 4 (`solver-training-incomplete` 2,
`unsupported-players` 2) are in its BENCH-REPORT. They are not hidden, but the README list is incomplete.

### 3.2 The 62-decision study, B1, refusals by budget

Source: `dev-records-0.37.0-M6.6/bench-b1/BENCH-REPORT.md`, section "62 decisions B1", total rows.

| budget (deals) | produced | approved | approx.-abstracted | refused | not run | refusal codes |
|---:|---:|---:|---:|---:|---:|---|
| 100,000 | 31 | 28 | 5 | 24 | 2 | insufficiently-trained 12, no-strategy-row 4, solver-timeout 4, hu-memory-refused 3, strategy-not-trained 1 |
| 250,000 | 47 | 43 | 5 | 10 | 0 | solver-timeout 4, hu-memory-refused 3, no-strategy-row 2, strategy-not-trained 1 |
| 500,000 | 46 | 43 | 4 | 10 | 2 | solver-timeout 3, hu-memory-refused 3, no-strategy-row 2, strategy-not-trained 1, analysis-timeout 1 |
| 1,000,000 | 39 | 38 | 2 | 21 | 0 | solver-training-incomplete 12, solver-timeout 4, hu-memory-refused 2, no-strategy-row 2, strategy-not-trained 1 |
| 2,000,000 | 11 | 11 | 0 | 51 | 0 | solver-training-incomplete 51 |
| 4,000,000 | 0 | 0 | 0 | 62 | 0 | solver-training-incomplete 62 |

- **solver-training-incomplete** dominates at the large budgets: 51 of 62 at 2,000,000 and 62 of 62 at 4,000,000, in B0 and
  in B1. The cause is the table (memory) budget, not a time limit. The Workbench gives this code only when mwcli reports
  `limitReached` ("mwcli reached its table limit before the requested deals", `analysis/mwcli-bridge.cjs`), and mwcli sets
  `limitReached` only when its table budget is reached (EightMax source `native/mw.cpp`, the training loop;
  `native/mwcli_analytics.hpp`: stop reason "memory budget"). The 6.5 study record also names the table limit
  (`dev-records-0.37.0-M6.6/b0/decisions62.md`). The B1 README and the coverage report first said "per-decision time limit";
  both are corrected. These decisions are refused, not produced.
- **not run (4 entries)**: shards 13 and 15 of `d62-b1` were still running when the job time limit stopped them. The run is
  INCOMPLETE, and those entries are counted as not run, never as produced (`dev-records-0.37.0-M6.6/bench-b1/README.md`).
- Preflop is 0 of 5 approved at every budget in B0 and in B1.

### 3.3 Value stability (reported, not gating)

Of 198 planned decisions: PASS 10, FAIL 90, NOT RUN 98. Preflop is 64 FAIL of 87
(`dev-records-0.37.0-M6.6/bench-b1/BENCH-REPORT.md`). This is a stability measure, not an accuracy measure. The 98 NOT RUN
are not passes.

## 4. The 18 Windows regression failures of EightMax 5.36

### 4.1 Input and outcome

The input was the 18 failures of the 5.36 Windows CI regression job, run 49549142817: 904 passed, 18 failed, 112 skipped,
build `7f8469d8a33cab7f` (branch eightmax-5.37, EightMax/WINDOWS-REGRESSION-FIXES-5.37.md, header). The fixes were made
in 5.37 package S1. The changed test expectations are listed in branch eightmax-5.37, EightMax/TEST-EXPECTATION-CHANGES-5.37.md.

Outcome on Windows CI:

| round | run | build | regression totals | the 18 |
|---|---|---|---|---|
| 1 | 49712095501 | `bb17b5fe2b7fc0b3` | 922 passed, 1 failed, 112 skipped, 0 timed out | 17 PASS, c1d520 FAIL |
| 2 | 49735825938 | `94e4ca4f56a7eba9` | 926 passed, 1 failed, 112 skipped | the only failure is c1d520 |
| 3 | 49765130678 | `e8192df0b53af998` | 933 passed, 1 failed, 113 skipped | the only failure is c1d520 |
| 4 | 49815438673 | `7f6da16c6019e6a4` (release build) | 933 passed, 1 failed, 113 skipped, 0 timed out | the only failure is c1d520, **OPEN** |

Sources: branch eightmax-5.37, EightMax/WINDOWS-CI-5.37-ROUND-1.md to -ROUND-4.md. Rounds 2 to 4 do not list the 18
one by one. They record one failure, c1d520, so none of the other 17 failed in those rounds. The skipped tests are not
passes.

### 4.2 Each failure, its cause and its fix

Numbering and content from branch eightmax-5.37, EightMax/WINDOWS-REGRESSION-FIXES-5.37.md, section 1. "Windows CI" is the
result of round 1.

| # | test | cause | fix | Windows CI |
|---|---|---|---|---|
| 1 | v514 eqtime `--build-id` | the MinGW C runtime writes text-mode stdout with `\r\n`; the regex expected `\n` | regex `\r?\n`; the bad-usage refusal loop, which the prepared 5.36 patch had turned into a comment by mistake, runs again | PASS |
| 2 | v517 "the 5.16 program" | the archived 5.16 program is a Linux ELF and cannot run on Windows | uses `EM_TEST_MWCLI_516` (the Windows 5.16 `mwcli.exe`); without it the test SKIPS with the exact reason; a variable naming a missing file FAILS | PASS (CI supplied the Windows 5.16 program, SHA-256 checked) |
| 3 | v518 "a translated state" | the same, for 5.17 | the same; without the program only one subtest is skipped | PASS (5.17 program supplied) |
| 4 | v518 "the games" | the same, for 5.17 | the same as #2 | PASS (5.17 program supplied) |
| 5 | v52 native host study | an undici parser assertion after response bodies were left unread (hypothesis H1) | the test helper `checkpoint_host.js` reads every response body to the end | PASS (18 pass, 0 fail in round 1; one run supports H1 but does not prove the intermittent failure is gone) |
| 6 | v520_hu c1d520 Ks7d2c | the Windows host runs the AVX2+FMA heads-up core; FMA contraction changes float32 rounding; the 100-iteration bound of the tool is fragile on every core | host variable `EIGHTMAX_HU_CORE=gen\|avx2\|auto`; the automatic-core test is kept with the **unchanged bound**, and a new test with `gen` must pass and equal the Linux record bit for bit | automatic core **FAIL** (kept on purpose); `gen` test PASS |
| 7-10 | v53, 4 probe tests | the MinGW PE linker resolves the unused study driver's `mw_*` symbols | link `study53_probe_stubs.cpp` on win32 (every stand-in aborts) | PASS |
| 11 | v536_hu check64 core | the check asserted `gen`; the Windows automatic core is avx2 | assert `c.build === s.core`, and `gen` only off Windows | PASS |
| 12 | v536_hu determinism (core sse) | the sse run was compared with the avx2 reference | on Windows: an sse reference at 1 thread; the source check names `em_hu_host_core_env` | PASS |
| 13 | v536_hu memMiB | `\r\n` on stderr | regex `\r?\n` | PASS |
| 14 | v55 bounded-payoff interval | the same link failure as #7 | stubs | PASS |
| 15-17 | v55 no payoff bound, exactness, ranking | cascade: `probeExe` was set before the build, so after #14's failed link the next tests started a missing file | `probeExe` set only after a successful build | PASS |
| 18 | v55 desktop checkpoints | the Windows host saves under `%USERPROFILE%\Documents\EightMax`; the test looked in `%USERPROFILE%\EightMax` | `checkpoint_host.saveDir(home)` follows the host's rule; the test also asserts that `/api/info` `saveDir` is that folder (a new assertion) | PASS |

The test-side review of package S1 found more problems, which 5.37 fixed (WINDOWS-REGRESSION-FIXES-5.37.md, section 7;
TEST-EXPECTATION-CHANGES-5.37.md, sections 4 and 6):

- three silent passes when an old program was missing (v515, v516, v518 games) are now SKIPS with a reason;
- seven groups of assertions that sat after a `//` on the same line, and so never ran, are restored to their own lines.

### 4.3 c1d520: why it still fails

| run | core | native raked | result | source |
|---|---|---|---|---|
| Windows CI 5.36 | avx2 (automatic) | 0.3006263503086691 | FAIL 29/30 | WINDOWS-REGRESSION-FIXES-5.37.md, 4.1 |
| Linux host 5.37, `EIGHTMAX_HU_CORE=avx2` | avx2 | 0.3006263503086691 | FAIL 29/30 (difference 8.674e-3 above the bound 6.4495e-3) | same |
| Linux host 5.37, `EIGHTMAX_HU_CORE=gen` | gen | 0.31054493360792584 | PASS 30/30 | same |
| Windows CI 5.37, rounds 2 to 4 | avx2 (automatic) | raked difference 8.674472795149324e-3 against the bound 6.450e-3 (= 2 x 3.175e-3 + 1e-4) | FAIL, the same number in each round (deterministic) | WINDOWS-CI-5.37-ROUND-3.md and -ROUND-4.md |

What the records establish (WINDOWS-REGRESSION-FIXES-5.37.md, sections 4.1, 4.3 and 8):

- The Linux host forced to the avx2 core reproduces the Windows CI figures bit for bit, natively. Windows, the runner and
  MinGW are not the cause.
- A scratch build of the avx2 object with `-ffp-contract=off` gives exactly the gen results. FMA contraction is the whole
  difference.
- No evidence was found that the avx2 core is wrong. At every measured iteration count up to 1,000, |gen - avx2| is of the
  same size as each core's distance from the independent JS core. Strategies were compared only at 1, 10, 100 and 1,000 iterations and at three
  nodes.
- The c1d520 rule (raked difference at most 2 x plain difference + 1e-4, judged at exactly 100 iterations) fails for the
  gen core too, at 10, 200, 500 and 1,000 iterations. gen passes at 100 iterations by chance, and avx2 fails there by chance.
- The FMA contraction depends on the compiler version (GCC 13 against GCC 15). The release programs are built with the
  pinned GCC 13 toolchain.

**Decision recorded in 5.37:** the bound is **not** widened. The automatic-core c1d520 test stays a FAIL on Windows
runners with AVX2+FMA. 5.37 is therefore **released but not fully accepted** (branch eightmax-5.37, EightMax/RELEASE-5.37.md).
The release record is the Linux full regression of the release build: 1047 tests, 1008 PASS, 0 FAIL, 39 SKIPPED. That is a
Linux result. It does not change the Windows FAIL.

## 5. Milestone 6.6 P1 defects

### 5.1 The launcher did not use the selected engine

**Defect (6.5).** `RUN-SOLVER-ANALYSIS.cmd` started the 6.4 analysis tool without `--engine-manager`. Every mode (serve,
analyze, identity, verify) therefore ran the pinned EightMax 5.35 program, and the 6.5 engine, run, store and compare
features of the panel could not be reached from the shipped launcher. The header still said "Milestone 6.4 ... with the
bundled EightMax 5.35" (`dev-records-0.37.0-M6.6/recon/workbench.md`, section 1.1).

**Fix (package W1, design section 5 item 1).** The launcher starts the engine-managed service by default. It keeps a `5.35`
choice, and it prints the engine in effect with id, version, build and how it was chosen.

- `analyze` and `verify` also print the engine choice on stderr (`docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md`, W1 review fix
  pass).
- With nothing selected, the launcher names the default engine. In the 6.6 tree that is
  `eightmax-5.37 (EightMax 5.37, build 7f6da16c6019e6a4, supported, trusted) - chosen: the default engine`
  (`docs/ENGINES-0.37.0-M6.6.md`, section 3).

Evidence:

| check | result | source |
|---|---|---|
| Windows dev CI round 1 | `RUN-SOLVER-ANALYSIS.cmd identity` printed VERIFIED EightMax 5.36 build 7f8469d8a33cab7f chosen by the engine manager; `5.35 identity` printed build 2e68f567199245a4 | `dev-records-0.37.0-M6.6/DEV-CI-ROUND-1.md` |
| Windows dev CI round 4 | exit 0; "Active engine: eightmax-5.36 (EightMax 5.36, build 7f8469d8a33cab7f, supported, trusted) - chosen: the default engine"; 5.35 identity exit 0 (5.37 was not yet bundled in that tree) | `dev-records-0.37.0-M6.6/DEV-CI-ROUND-4.md` |
| launcher names 5.37 as the default | checked with fake engines on Linux | `docs/ENGINES-0.37.0-M6.6.md`, section 3 |
| launcher names the **bundled 5.37** on Windows | PASS on a hosted Windows runner: "M6.6 R-W1 REAL Windows: the bundled 5.37 verifies (build, --capabilities 1.2.0) and is the default; the launcher identity names it; 5.36 selectable" ran and passed in the clean-folder suite of release CI round r7 (run 49964783825). On the PC: NOT RUN | `dev-records-0.37.0-M6.6/release-ci-r7/README.md` |

### 5.2 The timeout race of the engine-manager test

**Defect (6.5).** The test "M6.5 timeout: a hanging engine and its child are killed" failed in 2 of 4 6.5 CI suite runs,
and in 0 of 360 local runs (`dev-records-0.37.0-M6.6/recon/workbench.md`, section 2.3). Two causes:

- in the product, `killTree` in `analysis/mwcli-bridge.cjs` sent SIGKILL and waited for nothing. The bridge answered when the
  output pipes closed, which can happen before the killed process is a zombie;
- the test helper `alive()` reported a pid as alive when it had been reaped between two system calls (a false positive).

**Fix (package W1, design section 5 item 2).**

- Product: `killTree` returns a promise that resolves when every killed process is gone or a zombie (capped at 2 s).
  `runProcess` awaits it, and the result lists any survivors in `leftoverPids`.
- Windows: the process tree is listed first, then `taskkill /T /F`, then every listed pid is polled. This Windows branch is
  **NOT RUN on Windows** in the local evidence; the Windows CI job runs the new bridge test that covers it.
- Test: `alive()` treats ENOENT on the `/proc` read as gone. A new, stricter assertion requires `run.leftoverPids` to be
  `[]`. The 2 s wait of the 6.5 proposed patch was removed, so the strict 6.5 check at answer time applies again.

Source: `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md`, sections "Package W1 item 2" and "Package W1 review fix pass".

Stress evidence (360 runs each, 24 in parallel; same document):

| run | 6.5 bridge | 6.6 bridge |
|---|---|---|
| engine-manager timeout test | 360 of 360 pass (the CI failure does not reproduce locally) | 360 of 360 pass |
| new bridge test `tests/mwcli-bridge-0370m66.test.cjs` (timeout and cancel) | **64 of 360 runs FAIL** (68 failed tests) | 360 of 360 pass |
| whole new bridge file, fix pass, run 1 | - | 352 of 360: 8 runs failed in one test fixture ("a zombie counts as terminated"); the fixture was fixed, product unchanged |
| whole new bridge file, fix pass, run 2 | - | 360 of 360 pass |
| engine-manager test with the strict check at answer time | - | 360 of 360 pass |

Open: a grandchild that clears its environment is not found by the run tag. The pipe-holder handling is Linux only
(same document, W1 review fix pass).

### 5.3 The solver-pool failure and hang under load (package SP)

**Defect.** Under CPU load, `tests/solver-pool.test.cjs` "a factory that fails to initialise is reported, not hidden"
failed with "Missing expected rejection". The file then hung until the 1,800,000 ms file timeout. This happened in local
full-suite runs (package P and package I fix pass, `docs/SKIPPED-TESTS-0.37.0-M6.6.md`). Dev CI round 3 does not list it
as a failure (`dev-records-0.37.0-M6.6/DEV-CI-ROUND-3.md`).

**Cause** (`docs/SOLVER-POOL-TIMEOUT-0.37.0-M6.6.md`, section 1):

- When the main thread is busy, Node delivers the worker's `initError` message and its `exit` from one native callback.
- The 6.5 pool counted the normal exit as a crash and respawned the worker before `ready()` looked for the error. So
  `ready()` resolved instead of rejecting.
- The respawned worker failed again, in an endless loop (about 43 respawns per second). Because the test closed the pool only
  after the assertion, the file hung.

**Fix.**

- An initialisation failure of a slot's first worker is recorded on the pool, and that worker is not respawned. A
  replacement worker gets a bounded number of retries (default 2).
- `ready()` cannot hang, and `close()` settles running jobs.
- The test closes the pool in `finally`. No assertion, timeout or wall-clock bound changed.

Evidence (same document, sections 3 and 4):

| run | 6.5 | fixed |
|---|---|---|
| the subtest alone under load, 150 runs (series 4, every TAP kept) | **12 of 150 FAIL** then hang | 150 of 150 pass |
| race probe, main thread busy 300 ms, 20 pools | 20 of 20 `ready()` resolved (the bug) | 0 of 20 |
| new race test file | 0 pass, 1 fail, 5 cancelled | all pass |
| dev CI round 4 | - | the subtest passed on Windows and Linux (`DEV-CI-ROUND-4.md`) |

The same document finds the same pattern in the input-driver tests, which explains the Windows round 3 failure
"wrong token is refused" (8 s timeout, then an 1,800 s hang): the driver process was never ended on failure. The fix
changes only the tests; each test now ends its driver. The 8,000 ms bound was **not** raised. Why the first request took
more than 8 s on the runner is **not established**. The test passed in round 4.

Open, from the same document:

- `spawnTransport.close()` in `src/windows-input-driver.js` still does not end a driver that ignores end of input (an input
  module; not changed in 6.6);
- the driver test change has not run against the real driver except on Windows CI.

### 5.4 Other defects found by the dev CI rounds

| round | failure | cause | outcome | source |
|---|---|---|---|---|
| 3, Linux | M3.1 scenario M: `'WARNING' !== 'PASS'` | a 6.6 defect: `tools/make-manifest.py` left out every file named `SHA256SUMS.txt`, not only the top-level manifest | fixed in dev commit df306c6; a new test fails directly on any unlisted release file; no acceptance criterion changed | `DEV-CI-ROUND-3.md` |
| 3, CI | re-run results not published | results branches were not named per attempt | fixed in the workflow | `DEV-CI-ROUND-3.md` |
| R-W1 full suite, run 2 | `solver-analysis-ui-0370m66` "database table rows 3 !== 2" (intermittent) | a race in the test: the result text appears before the table redraws | the test waits until the table shows 2 rows; the expected count is unchanged | `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md`, R-W1 fix pass |
| R-W1 full suite, run 1 | 11 failures | a stray `.pyc` file left by the package's own check | INVALID as a result of the tree; file removed | Workbench 6.6 tree, `evidence/0.37.0-m66/engine-bundle-537/full-suite-2205993.txt` |

Dev CI round 4: Windows 2098 tests, 1946 pass, 0 fail, 0 cancelled, 152 skipped; Linux 2095 tests, 2042 pass, 0 fail,
0 cancelled, 53 skipped (`dev-records-0.37.0-M6.6/DEV-CI-ROUND-4.md`).

### 5.5 Review of skipped tests

Design section 5 item 5 asked for two things: run the FFmpeg tests on Linux CI and set `EIGHTMAX_TEST_CLI` on Windows CI,
and list every remaining skip with its reason (`docs/SKIPPED-TESTS-0.37.0-M6.6.md`).

- **The 6.5 baseline.** The 6.5 CI suite had 52 skips. 44 of them depended on the native 5.1 CLI (`EIGHTMAX_TEST_CLI`),
  including 18 that print no reason (`skip: !native`). 6 were FFmpeg skips
  (`dev-records-0.37.0-M6.6/recon/workbench.md`, section 3).
- **What changed on CI.** On Windows dev CI round 1, `EIGHTMAX_TEST_CLI` was set (5.1 CLI, SHA checked), so the 44 CLI tests
  ran on Windows. On Linux, FFmpeg was installed and nothing skipped for FFmpeg (`DEV-CI-ROUND-1.md`).
- **The local reference run.** 119 skips: 44 for the 5.1 CLI (no Linux build exists), 34 input-driver tests without
  Mono, 16 other Mono tests, 21 without PowerShell 7, 2 without the .NET SDK, and 2 others (a Windows-only fake engine, the
  5.25 folder). Each is listed with its reason.
- **Real-engine tests.** New real-engine tests skip without their engine variable. CI gates turn such a skip into a failure.
  The real tests ran in the package I full suite with the real 5.36 and 5.37 engines (145 skips there: dependency skips, the tests that need the pinned Linux 5.35 program (NOT RUN), the
  Windows-only tests and the 5.25 folder test),
  and in Q537 round 2 (39 PASS, 0 FAIL, 0 SKIPPED; `dev-records-0.37.0-M6.6/q537-r2/README.md`).
- **Round 4 against round 3** (`DEV-CI-ROUND-4.md`). No test that ran in round 3 is skipped in round 4. The new skips are new
  6.6 tests that need a real Linux engine, Windows or a browser. The record names where each of them ran.

A skip is not a pass. The tests that still skip on CI are: on Linux, the 44 5.1 CLI tests, the PowerShell and .NET tests and
the Windows fake-engine test; on both jobs, the 5.25 folder test (`docs/SKIPPED-TESTS-0.37.0-M6.6.md`, "What stays SKIPPED
on CI").

## 6. No tolerance was raised

| place | statement in the record |
|---|---|
| 5.37 test expectations | "No test, threshold, tolerance or bound was loosened, removed or skipped to get a pass. A SKIP is never counted as a pass." (branch eightmax-5.37, EightMax/TEST-EXPECTATION-CHANGES-5.37.md) |
| c1d520 | "The bound is not widened. It remains an OPEN failure, not a pass." (branch eightmax-5.37, EightMax/WINDOWS-CI-5.37-ROUND-4.md) |
| 6.6 test expectations | "No test was disabled, skipped or removed, and no acceptance threshold changed." (`docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md`) |
| quality thresholds | `ev-ci95` 2 % of the pot, `continuation-fallback` 0.25, 3 seeds: FROZEN and unchanged (`docs/EV-AND-FALLBACK-0.37.0-M6.6.md`) |
| solver pool and driver tests | "Nothing was relaxed: no assertion, timeout or bound changed." The 8,000 ms driver bound and the `wall < 700` / `< 1500` bounds are unchanged (`docs/SOLVER-POOL-TIMEOUT-0.37.0-M6.6.md`) |
| heads-up quality | 1 % exploitability threshold unchanged; the 9.86 % of a 30-iteration memory run is reported as not converged and not a quality result (branch eightmax-5.37, EightMax/HU-CELLS-5.37-ROUND-2.md) |

Some test expectations did change, each with a written reason. Examples:

- the API version lists (1.0.0 to 1.2.0);
- the `--ev` `samples` range in v41, raised from 2,000,000 to 64,000,000 because 5.37 accepts that maximum; the value just
  outside the range must still be refused;
- the engine pins for the bundled 5.37;
- one test now waits for a table redraw.

None of these widens a numerical tolerance on a result. Several are stricter than before (`leftoverPids`, the `/api/info`
`saveDir` assertion, the restored assertions).

## 7. What remains open

| item | class | source |
|---|---|---|
| c1d520, automatic AVX2+FMA heads-up core on Windows | FAIL, OPEN | WINDOWS-CI-5.37-ROUND-4.md |
| 7 heads-up flop cells over the memory limit | refused (`hu-memory-refused`) | bench-b1/BENCH-REPORT.md |
| 6 heads-up turn and river cells over 7,200 s | refused (`solver-timeout`) | same |
| continuation fallback above 0.25 in B1: 39 cells (37 preflop, 2 turn) | produced, not approved | same |
| 2 EV-capped 4-bet cells (also among the 39 above) | produced, not approved | same |
| unseen set: 34 refusals, 13 NOT RUN by design | refused / NOT RUN | same |
| 4 own-route entries of `d62-b1` | NOT RUN (INCOMPLETE run) | bench-b1/README.md |
| launcher with the bundled 5.37 on the PC | NOT RUN (on a hosted Windows runner: PASS in release CI round r7, section 5.1) | `docs/ENGINES-0.37.0-M6.6.md`; `dev-records-0.37.0-M6.6/release-ci-r7/README.md` |
| Windows branch of the new `killTree` (local evidence) | NOT RUN locally; covered only by the Windows CI test | `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md` |
| cause of the 8 s first-request timeout of the input driver (dev CI round 3) | not established | `DEV-CI-ROUND-3.md`, `DEV-CI-ROUND-4.md` |
| heads-up time model: CI-sweep terms on the final build, 2 to 8 GB trees | NOT RUN | `docs/RESOURCE-LIMITS-AND-ABSTRACTION-0.37.0-M6.6.md` |
| the B1 README's "larger memory limit" statement | needs correction or explanation (section 2.3) | bench-b1/README.md, m66-bench-request.json |

None of these is counted as a pass.
