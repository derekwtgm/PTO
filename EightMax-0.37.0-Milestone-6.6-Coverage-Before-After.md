# EightMax Test Workbench 0.37.0, Milestone 6.6: coverage before and after (P3 / P6)

## Summary

This report compares two benchmark runs on the same decisions:

- **B0** (before): the Workbench 6.5 tools and settings, with the EightMax 5.36 Linux release build `7f8469d8a33cab7f`.
- **B1** (after): the Workbench 6.6 tools and settings, with an EightMax 5.37 build.

Both runs were made on GitHub Actions. Both use the planned decisions as denominators, so a decision without a result counts
as not run and is never dropped. Sources: `dev-records-0.37.0-M6.6/b0/README.md`, `dev-records-0.37.0-M6.6/b0-unseen/README.md`,
`dev-records-0.37.0-M6.6/bench-b1/README.md` and `dev-records-0.37.0-M6.6/bench-b1/BENCH-REPORT.md`.

| set | B0 | B1 | B1 result against its development target |
|---|---|---|---|
| 134 cells, produced (exact tree) | 115 / 134 (85.8 %) | 115 / 134 (85.8 %) | target >= 95 %: **missed** |
| 134 cells, quality-approved | 46 / 134 (34.3 %) | 76 / 134 (56.7 %) | target >= 75 %: **missed** |
| 134 cells, median continuation-fallback share | 36.1 % | 23.9 % | target < 15 %: **missed** |
| unseen set (64), produced | 17 / 64 (26.6 %) | 17 / 64 (26.6 %) | target >= 95 %: **missed** |
| unseen set (64), quality-approved | 6 / 64 (9.4 %) | 10 / 64 (15.6 %) | target >= 75 %: **missed** |
| unseen set (64), median continuation-fallback share | 41.7 % | 13.6 % | target < 15 %: met, on 35 decisions |
| 62-decision study, median continuation-fallback share | 9.0 % to 21.8 % | 0.5 % to 6.5 % | target < 15 %: met at every budget with a measured value |
| 2,776-situation matrix (static support classes) | 2,631 / 34 / 111 | 2,631 / 34 / 111 | unchanged; the trained run is NOT RUN |

In short:

- Quality approval on the 134 cells rose from 46 to 76. Most of the gain is preflop (6 to 31).
- Availability on the 134 cells did not change (115 of 134).
- The median continuation fallback fell from 36.1 % to 23.9 % but stays above the 15 % target.
- **Every availability and quality target is missed on the 134 cells and on the unseen set, overall and on every street.**
  On the 62-decision study, availability, overall approval, preflop and river are missed at every budget. Only flop
  (81.3 % at 250,000 and 500,000) and turn (75 % at 500,000 only) reach their per-street figures, at single budgets on 16
  and 20 decisions (section 4.1).
- The median continuation-fallback target is met on the unseen set and on the 62-decision study, and missed on the 134 cells.
- **The B1 run is INCOMPLETE.** Two shards of the 62-decision study (`d62-b1` shards 13 and 15) did not finish. Their 4
  own-route entries are counted as not run (section 4.2).
- These are development targets, not acceptance thresholds. A target is never reported as a pass.
- No figure here is a measure of GTO accuracy. Every report has gtoClaim false and accuracyVerified false.

## 1. Definitions

The classes are those of `tools/bench-report-0370m66.cjs`, as printed at the top of `dev-records-0.37.0-M6.6/bench-b1/BENCH-REPORT.md`:

| class | meaning |
|---|---|
| produced (exact tree) | the decision was solved on its exact tree. **Includes** quality-approved. |
| quality-approved | produced, and every gating quality check passed |
| approximate-abstracted | solved with a labelled abstraction (new in 6.6). Counted separately and **never** counted as produced. |
| refused | the analyzer or solver refused the decision, with a reason code |
| not run | no result: by design (outside every route), or because the shard did not finish (absent) |

The quality thresholds are frozen and did not change in 6.6 (`dev-records-0.37.0-M6.6/DESIGN-0.37.0-M6.6-and-5.37.md`, section 0.3, lines 33 and 34):

- EV 95 % confidence half width at most 2 % of the pot;
- continuation fallback below 0.25;
- heads-up exploitability 1 %.

The **continuation-fallback share** is the part of the continuation strategy that came from the fallback, not from training.
It is reported for every multiway postflop and preflop decision that has one. It is not reported for heads-up DCFR decisions.

**The targets** come from the 6.6 design ("design 6", as quoted in `docs/BENCHMARKS-0.37.0-M6.6.md`, section 4, of the dev
tree). They are not tests:

- availability (produced) >= 95 %;
- quality-approved >= 75 % overall, and 80 / 75 / 75 / 90 % on preflop / flop / turn / river;
- median continuation-fallback share < 15 %.

## 2. The engines and the runs

| | B0 | B1 |
|---|---|---|
| Workbench settings | 6.5 (6.5 RC2 tools, tree `199bf55`) | 6.6 |
| engine | 5.36 release build `7f8469d8a33cab7f` | 5.37 build `e8192df0b53af998` |
| run (134 cells, 62 decisions) | GitHub Actions 49688348770, attempt 2 | GitHub Actions 49765619767 (188 jobs, 185 succeeded) |
| run (unseen set) | GitHub Actions 49765498716 (8 shards, all finished) | part of run 49765619767 (16 shards, all finished) |
| run verdict | complete | **INCOMPLETE** (`d62-b1` shards 13 and 15 unfinished) |

Sources: `dev-records-0.37.0-M6.6/b0/README.md`, `dev-records-0.37.0-M6.6/b0-unseen/README.md`, `dev-records-0.37.0-M6.6/bench-b1/README.md`.

**B1 did not run on the 5.37 release build `7f6da16c6019e6a4`.** It started before the release build was final, so it ran
build `e8192df0b53af998`. According to `dev-records-0.37.0-M6.6/bench-b1/README.md`, the two builds differ in only two
places under `source/native` and `source/wasm`:

- the `resultCompatibleWith` list printed by `capabilities` (`mwcli.cpp`);
- documentation (`MW-PROTOCOL.md`).

No solver code changed. This was established by comparing the source. B1 was **not** run again on `7f6da16c6019e6a4`.

## 3. The 134-cell sample

### 3.1 By street

Source: `dev-records-0.37.0-M6.6/bench-b1/BENCH-REPORT.md`, sections "134 cells B0" and "134 cells B1".

| street | decisions | produced B0 | produced B1 | approved B0 | approved B1 | approx.-abstracted B0 / B1 | refused B0 / B1 | not run B0 / B1 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| preflop | 71 | 68 (95.8 %) | 68 (95.8 %) | 6 (8.5 %) | 31 (43.7 %) | 0 / 0 | 3 / 3 | 0 / 0 |
| flop | 22 | 15 (68.2 %) | 15 (68.2 %) | 12 (54.5 %) | 15 (68.2 %) | 0 / 0 | 7 / 7 | 0 / 0 |
| turn | 20 | 16 (80 %) | 16 (80 %) | 12 (60 %) | 14 (70 %) | 0 / 1 | 4 / 3 | 0 / 0 |
| river | 21 | 16 (76.2 %) | 16 (76.2 %) | 16 (76.2 %) | 16 (76.2 %) | 0 / 2 | 5 / 3 | 0 / 0 |
| **total** | **134** | **115 (85.8 %)** | **115 (85.8 %)** | **46 (34.3 %)** | **76 (56.7 %)** | **0 / 3** | **19 / 16** | **0 / 0** |

| | B0 | B1 |
|---|---:|---:|
| median continuation-fallback share (81 decisions measured) | 36.1 % | 23.9 % |
| decisions with a continuation-fallback share above 0.25 (of 81) | 53 | 39 |
| largest continuation-fallback share | 1.0 | 0.993 |
| analysis seconds, total | 32,128 | 90,858 |

The fallback counts above 0.25 and the largest values were counted from the per-cell tables of `BENCH-REPORT.md`. B0's figures
(53 of 81, maximum 1.0) agree with `dev-records-0.37.0-M6.6/b0/README.md`.

B1 needed about 2.8 times the analysis time of B0 (90,858 s against 32,128 s). Summed by class from the per-cell table
"134 cells B1" in `BENCH-REPORT.md`, most of the extra time is in the heads-up cells that B0 refused:

- the 6 `solver-timeout` cells took 43,202 s;
- the 3 approximate-abstracted cells took 16,166 s;
- the 76 quality-approved cells took 25,838 s and the 39 produced, not approved cells 5,171 s.

B1 also ran two-stage EV (from the B1 aggregates line): 62 decisions ran a second stage, 15 did not need one, 2 were capped
and 2 were not applicable.

### 3.2 Against the targets

| figure | target | B0 | B1 | B1 against the target |
|---|---|---:|---:|---|
| availability (produced) | >= 95 % | 85.8 % | 85.8 % | missed by 9.2 points |
| quality-approved, all streets | >= 75 % | 34.3 % | 56.7 % | missed by 18.3 points |
| quality-approved, preflop | >= 80 % | 8.5 % | 43.7 % | missed by 36.3 points |
| quality-approved, flop | >= 75 % | 54.5 % | 68.2 % | missed by 6.8 points |
| quality-approved, turn | >= 75 % | 60 % | 70 % | missed by 5 points |
| quality-approved, river | >= 90 % | 76.2 % | 76.2 % | missed by 13.8 points |
| median continuation-fallback share | < 15 % | 36.1 % | 23.9 % | missed by 8.9 points |

**No target is met on the 134-cell sample.**

### 3.3 Moves between classes, B0 to B1 (same decisions)

Source: `BENCH-REPORT.md`, the "B0 -> B1 class moves" line.

| move | count |
|---|---:|
| produced to quality-approved | 30 |
| quality-approved to quality-approved | 46 |
| produced to produced (still not approved) | 39 |
| refused to refused | 16 |
| refused to approximate-abstracted | 3 |
| **any move down** | **0** |

### 3.4 Why produced cells are still not approved (B0 and B1)

Counted from the per-cell tables "134 cells B0" and "134 cells B1" in `BENCH-REPORT.md`, which have one row per cell.

| | B0 (69 produced, not approved) | B1 (39 produced, not approved) |
|---|---:|---:|
| continuation-fallback check FAIL | 53 | 39 |
| EV 95 % confidence check (ev-ci95) FAIL | 64 | 2 |

A cell can fail both checks. In B1, 37 of the 39 cells that are produced but not approved are preflop and 2 are turn. Every
one of the 39 fails the continuation-fallback check.

In B1, the EV check is almost solved: 2 failures against 64 in B0. The fallback is now what blocks approval, mainly preflop.

### 3.5 Refusals, B0 against B1

| refusal | B0 | B1 |
|---|---:|---:|
| hu-memory-refused | 16 (flop 7, turn 4, river 5) | 7 (all flop) |
| solver-timeout (the 7,200 s solve limit) | 0 | 6 (turn 3, river 3) |
| no-strategy-row (preflop) | 2 | 2 |
| strategy-not-trained (preflop) | 1 | 1 |
| **refused, total** | **19** | **16** |
| approximate-abstracted (not a refusal, not produced) | 0 | 3 |

With the larger memory limit of 6.6, 9 of the 16 heads-up cells that B0 refused now start. Of those 9 (from
`dev-records-0.37.0-M6.6/bench-b1/README.md`):

- 6 do not finish within 7,200 s on the hosted runner and are refused as `solver-timeout`;
- 3 are solved with an abstraction and reported as approximate-abstracted, **not** as produced:
  - `B:c6:100bb:turn:single-raised:facing-bet`;
  - `B:c6:100bb:river:single-raised:first`;
  - `B:t8:25bb:river:limped:facing-bet`.

The 7 flop memory refusals and the 6 timeouts remain open (items P4 and P5).

## 4. The 62-decision budget study

### 4.1 By budget, on each decision's own route

Source: `BENCH-REPORT.md`, sections "62 decisions B0" and "62 decisions B1". All counts are out of 62 decisions.

| budget (deals) | produced B0 | produced B1 | approved B0 | approved B1 | approx.-abstracted B1 | not run B1 | median fallback B0 (n) | median fallback B1 (n) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 100,000 | 31 | 31 | 25 | 28 | 5 | **2** | 13.2 % (13) | 6.5 % (12) |
| 250,000 | 47 | 47 | 39 | 43 | 5 | 0 | 21.8 % (15) | 2.6 % (15) |
| 500,000 | 47 | 46 | 38 | 43 | 4 | **2** | 14.3 % (15) | 1.6 % (14) |
| 1,000,000 | 38 | 39 | 31 | 38 | 2 | 0 | 17.9 % (14) | 1.0 % (14) |
| 2,000,000 | 11 | 11 | 10 | 11 | 0 | 0 | 9.0 % (6) | 0.5 % (6) |
| 4,000,000 | 0 | 0 | 0 | 0 | 0 | 0 | - (0) | - (0) |

Notes on the table:

- (n) is the number of decisions with a measured continuation-fallback share. These medians rest on 6 to 15 decisions.
- B0 has 0 approximate-abstracted and 0 not run at every budget.
- Availability falls at the larger budgets in both runs. The MCCFR training reaches the study's table (memory) budget before
  the requested deals and is refused as `solver-training-incomplete` (51 of 62 at 2,000,000 and 62 of 62 at 4,000,000, in
  both runs). The code fixes the cause: the Workbench gives this code only when mwcli reports `limitReached`
  (`analysis/mwcli-bridge.cjs`), and mwcli sets `limitReached` only when its table budget is reached (EightMax source
  `native/mw.cpp`, the training loop; `native/mwcli_analytics.hpp`: stop reason "memory budget"), not on a time limit. It is
  a refusal, never counted as produced.

**Preflop is 0 of 5 approved at every budget, in B0 and in B1.**

Against the targets, at the best budget of B1 (250,000 and 500,000):

- produced is 47 and 46 of 62 (75.8 % and 74.2 %), against >= 95 %: **missed**;
- approved is 43 of 62 (69.4 %), against >= 75 %: **missed**;
- by street at 500,000, approval is 0 / 81.3 / 75 / 71.4 % against 80 / 75 / 75 / 90 %. Preflop and river are **missed**
  at every budget. Flop is at or above its figure at 250,000 and 500,000 (81.3 %); turn reaches its figure at 500,000 only
  (75 %, 70 % at 250,000). These are single-budget figures on 16 and 20 decisions, not a pass.
- the median fallback is below 15 % at every budget with a measured value.

### 4.2 The INCOMPLETE shards of `d62-b1`

Sources: `dev-records-0.37.0-M6.6/bench-b1/README.md`, `SHARDS.json`, `SUMMARY.json` and the "Shards" section of `BENCH-REPORT.md`.

| set | shards | found | missing | timed out | failed | unfinished | longest shard |
|---|---:|---:|---|---|---|---|---:|
| d62-b1 | 60 | 60 | - | - | - | **13, 15** | 16,812 s |

- Shards 13 and 15 were still running when the job time limit stopped them. Their exit code is recorded as -1, with no wall time.
- The merge job marked the run INCOMPLETE (`"complete": false` in `SUMMARY.json`) and ended with a failure. That is the
  intended behaviour: an incomplete run is never green.
- B1 has 972 entries, 368 of them on the decisions' own routes. B0 has 978 entries, 372 on the own routes.
- The 4 own-route entries that are absent from B1 are counted as **not run**, never as produced:

| decision | budget | B0 class | B1 |
|---|---:|---|---|
| `B:c6:100bb:river:single-raised:first` | 100,000 | refused | NOT RUN (shard unfinished) |
| `B:c6:100bb:river:single-raised:first` | 500,000 | refused | NOT RUN (shard unfinished) |
| `C:c6:100bb:rake:river-multiway-facing-bet` | 100,000 | quality-approved | NOT RUN (shard unfinished) |
| `C:c6:100bb:rake:river-multiway-facing-bet` | 500,000 | quality-approved | NOT RUN (shard unfinished) |

These four were found by comparing the per-decision tables of B0 and B1 in `BENCH-REPORT.md`.

B1's river and total figures at 100,000 and 500,000 are therefore lower bounds. At those budgets the rake decision was quality-approved
in B0, and in B1 at 250,000 and 1,000,000. Every other set of the run is complete. No shard timed out, failed or went missing.

### 4.3 Moves between classes, B0 to B1 (the 368 entries present in both)

Counted by joining the per-decision tables of B0 and B1 in `BENCH-REPORT.md`:

| move | entries |
|---|---:|
| quality-approved to quality-approved | 141 |
| produced to quality-approved | 20 |
| produced to produced | 11 |
| refused to quality-approved | 2 |
| refused to approximate-abstracted | 16 |
| refused to refused | 178 |
| **any move down** | **0** |

## 5. The unseen validation set (64 decisions)

The unseen set was drawn with a fixed seed from recorded play, and no decision in it was used in development.

### 5.1 B0 against B1

Sources: `dev-records-0.37.0-M6.6/b0-unseen/BENCH-REPORT.md` (B0) and `dev-records-0.37.0-M6.6/bench-b1/BENCH-REPORT.md` (B1).

| street | decisions | produced B0 | produced B1 | approved B0 | approved B1 | refused B0 / B1 | not run by design B0 / B1 |
|---|---:|---:|---:|---:|---:|---:|---:|
| preflop | 16 | 8 | 8 | 0 | 1 | 8 / 8 | 0 / 0 |
| flop | 16 | 3 | 3 | 2 | 3 | 6 / 6 | 7 / 7 |
| turn | 16 | 1 | 1 | 1 | 1 | 13 / 13 | 2 / 2 |
| river | 16 | 5 | 5 | 3 | 5 | 7 / 7 | 4 / 4 |
| **total** | **64** | **17 (26.6 %)** | **17 (26.6 %)** | **6 (9.4 %)** | **10 (15.6 %)** | **34 / 34** | **13 / 13** |

| figure | target | B0 | B1 | B1 against the target |
|---|---|---:|---:|---|
| availability (produced) | >= 95 % | 26.6 % | 26.6 % | **missed** |
| quality-approved, all streets | >= 75 % | 9.4 % | 15.6 % | **missed** |
| quality-approved, preflop / flop / turn / river | 80 / 75 / 75 / 90 % | 0 / 12.5 / 6.3 / 18.8 % | 6.3 / 18.8 / 6.3 / 31.3 % | **missed on every street** |
| median continuation-fallback share (35 decisions) | < 15 % | 41.7 % | 13.6 % | met |
| approximate-abstracted | | 0 | 0 | |

Moves between classes, counted by joining the per-decision tables of the two reports:

| move | count |
|---|---:|
| produced to quality-approved | 4 |
| quality-approved to quality-approved | 6 |
| produced to produced | 7 |
| refused to refused | 34 |
| not run to not run | 13 |
| any move down | 0 |

### 5.2 What limits the unseen set

**The refusals** are the same 34 in both runs:

- `insufficiently-trained` 22;
- `no-strategy-row` 5;
- `strategy-not-trained` 3;
- `solver-training-incomplete` 2;
- `unsupported-players` 2.

The preflop cells mostly fall outside the trained strategy rows.

**13 decisions are NOT RUN by design.** They are postflop with 7 or 8 live players (flop 7, turn 2, river 4), and the
translator has no route for them (`unsupported-players`). They stay in the denominator. They are not passes and not solver refusals.

**The set has a source bias.** According to `docs/BENCHMARKS-0.37.0-M6.6.md`, section 3.4, of the dev tree:

- the recorder's scripted players check whenever they can, so the postflop decisions are almost all limped multiway pots;
- the set holds no heads-up postflop decision, so it does not exercise the heads-up DCFR route.

**The 134-cell gain does not generalise yet.** Availability is unchanged and approval rose by only 4 decisions. Availability
on this set is not comparable with the 134-cell figure, because of the 13 decisions that are not run by design.

**Note on the B1 README.** `dev-records-0.37.0-M6.6/bench-b1/README.md` says that "B0 was not run on" the unseen set, and the
B1 report prints "unseen B0: NOT RUN (no input)". That is true of run 49765619767. B0 was run on the unseen set separately, in
run 49765498716 (`dev-records-0.37.0-M6.6/b0-unseen/`), and section 5.1 uses that run.

## 6. The 2,776-situation matrix

Source: `BENCH-REPORT.md`, section "2,776-situation matrix (STATIC support, no training)".

The matrix is run **static** only. It assigns each situation a support class from the engine's capabilities and trains nothing.
Produced and quality-approved are not defined for it.

| street | cells | exact | precomputed | approximate | unsupported | default path: precomputed | default path: trained | default path: unsupported |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| preflop | 1,654 | 1,590 | 0 | 34 | 30 | 379 | 1,211 | 64 |
| flop | 432 | 379 | 0 | 0 | 53 | 0 | 379 | 53 |
| turn | 308 | 294 | 0 | 0 | 14 | 0 | 294 | 14 |
| river | 382 | 368 | 0 | 0 | 14 | 0 | 368 | 14 |
| **total** | **2,776** | **2,631** | **0** | **34** | **111** | **379** | **2,252** | **145** |

- B0 (capabilities of 5.36 `7f8469d8a33cab7f`) and B1 (capabilities of 5.37 `e8192df0b53af998`) are **identical**.
  All 2,776 cells are unchanged, with 0 moves.
- Both runs recorded the same hands (fingerprint `3599247c...`).
- In both runs, 12 cells are skipped, 5 are not produced by the simulator and 1 is not run.
- "Exact" here is a support class (the line can be solved natively). It is not a result class.

**The trained run of the 2,776 situations is NOT RUN.** It would give produced and quality-approved for each situation. At the
B0 cost of the 134 cells (32,128 analysis seconds, about 240 s per cell) it would take about 185 machine hours. It needs a
decision by the design owner: either a sample or a dedicated machine (`docs/BENCHMARKS-0.37.0-M6.6.md`, section 9, item 6, of
the dev tree; `dev-records-0.37.0-M6.6/bench-b1/README.md`).

The 6.5 coverage report (`EightMax-0.37.0-Milestone-6.5-Coverage-Before-After.md`) gives 1974 / 0 / 706 / 96 for the same
matrix. That figure came from an earlier 6.5 run and is not the B0 of this report. The 6.5 report states that its matrix was
built with the recorded capabilities of 5.36 build `ef359583d4288fdc`, which has no `huSolver`, so heads-up postflop cells
counted as "approximate (opt-in only)" there. B0 and B1 here use engines that list `huSolver` (`docs/BENCHMARKS-0.37.0-M6.6.md`,
section 1, of the dev tree). The two figures are therefore not compared cell by cell here.

## 7. Value stability (reported, not gating)

Source: `BENCH-REPORT.md`, section "Value stability". There are 198 planned decisions, from B1 only.

| street | decisions | PASS | FAIL | NOT RUN |
|---|---:|---:|---:|---:|
| preflop | 87 | 4 | 64 | 19 |
| flop | 38 | 4 | 5 | 29 |
| turn | 36 | 1 | 9 | 26 |
| river | 37 | 1 | 12 | 24 |
| **total** | **198** | **10** | **90** | **98** |

- The 98 NOT RUN are not passes.
- Multiway values have no uniqueness theorem, so this measures stability, not accuracy.
- Preflop values are unstable between repeated runs at the benchmark budget (64 of 87 FAIL). This agrees with the low
  preflop approval rate.

## 8. Targets: what is met and what is missed

| target | 134 cells (B1) | unseen 64 (B1) | 62 decisions (B1, best budget) |
|---|---|---|---|
| availability >= 95 % | **missed** (85.8 %) | **missed** (26.6 %) | **missed** (75.8 % at 250,000) |
| quality-approved >= 75 % | **missed** (56.7 %) | **missed** (15.6 %) | **missed** (69.4 % at 250,000 and 500,000) |
| preflop >= 80 % | **missed** (43.7 %) | **missed** (6.3 %) | **missed** (0 of 5 at every budget) |
| flop >= 75 % | **missed** (68.2 %) | **missed** (18.8 %) | reached at 250,000 and 500,000 (81.3 %, 16 decisions); missed at the other budgets |
| turn >= 75 % | **missed** (70 %) | **missed** (6.3 %) | reached at 500,000 only (75 %, 20 decisions); missed at the other budgets |
| river >= 90 % | **missed** (76.2 %) | **missed** (31.3 %) | **missed** (at most 76.2 %) |
| median continuation fallback < 15 % | **missed** (23.9 %) | met (13.6 %) | met at every budget with a measured value |

The 62-decision figures are per budget, on 16 to 21 decisions per street and only 5 preflop. The 62-decision B1 run is
INCOMPLETE (section 4.2).

## 9. NOT RUN, INCOMPLETE and limitations

| item | status |
|---|---|
| `d62-b1` shards 13 and 15 | INCOMPLETE: 4 own-route entries NOT RUN (section 4.2) |
| unseen set, postflop with 7 or 8 live players | NOT RUN by design: 13 of 64 decisions, in the denominator |
| trained run of the 2,776 situations | NOT RUN (about 185 machine hours; needs a decision) |
| value stability | NOT RUN for 98 of 198 decisions |
| B1 on the release build `7f6da16c6019e6a4` | NOT RUN. B1 ran on `e8192df0b53af998`; no solver code differs, by source comparison only (section 2). |
| heads-up cells that start but do not finish within 7,200 s | 6 refused as `solver-timeout` (open, P4 / P5) |
| heads-up flop cells over the memory limit | 7 refused as `hu-memory-refused` (open, P4 / P5) |
| Windows | every figure here is from Linux runners on GitHub Actions; no Windows or PC benchmark run is reported here |

None of these is counted as a pass.
