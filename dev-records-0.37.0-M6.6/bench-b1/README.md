# Benchmark B1: Workbench 6.6 settings with engine 5.37, compared with B0 (Workbench 6.5 settings, engine 5.36)

Run: GitHub Actions run 49765619767 (workflow "package B - sharded benchmark"), 188 jobs. The results are on the
branch `m66-0370-results/49765619767-m66-b1`. This folder holds copies of `BENCH-REPORT.md` (every table and every
per-decision row), `SUMMARY.json`, `SHARDS.json`, the request and the engine identity.

## Verdict of the run: INCOMPLETE

185 of the 188 jobs succeeded. Two shards of the 62-decision set (`d62-b1` shards 13 and 15) were still running when
the job's time limit stopped them. The merge job therefore marked the run INCOMPLETE and ended with a failure, which
is correct. The decisions those shards had not finished are counted as **not run**, never as produced: 2 own-route
entries at budget 100,000 and 2 at budget 500,000. Every other set is complete. No shard timed out, failed or went
missing.

## The engine that B1 used

| | |
|---|---|
| engine | 5.37 build `e8192df0b53af998`, built on the runner from PTO `eightmax-5.37` commit `31f0c8a9`, with gcc-13 13.3.0 (pinned) |
| program SHA-256 | `2f7cf0173ceb5bea99960f8aa423983c9183f3d913f255755f6b2c13d59ffaf8` |
| final 5.37 release build | `7f6da16c6019e6a4` |

B1 was started before package T finished, so it ran the S3 build `e8192df0b53af998` and not the release build.
Between the two, `source/native` and `source/wasm` differ in two places only:

- `mwcli.cpp` changes the `resultCompatibleWith` list printed by `capabilities`;
- `MW-PROTOCOL.md` changes documentation.

No solver code changed. The build id differs because it is a hash of the source, documents included. These are
therefore the release build's solver results under another build id. This was established by comparing the source,
not by running B1 again on 7f6da16c6019e6a4.

## Results (targets are development targets, not tests; none is reported as a pass)

### 134-cell sample, the same decisions in B0 and B1

| | B0 (6.5, 5.36) | B1 (6.6, 5.37) | target |
|---|---:|---:|---|
| produced (exact tree) | 115 / 134 (85.8 %) | 115 / 134 (85.8 %) | >= 95 % |
| quality-approved, all streets | 46 / 134 (34.3 %) | 76 / 134 (56.7 %) | >= 75 % |
| quality-approved, preflop | 6 / 71 (8.5 %) | 31 / 71 (43.7 %) | >= 80 % |
| quality-approved, flop | 12 / 22 (54.5 %) | 15 / 22 (68.2 %) | >= 75 % |
| quality-approved, turn | 12 / 20 (60 %) | 14 / 20 (70 %) | >= 75 % |
| quality-approved, river | 16 / 21 (76.2 %) | 16 / 21 (76.2 %) | >= 90 % |
| median continuation-fallback share (81 decisions) | 36.1 % | 23.9 % | < 15 % |
| refused | 19 | 16 | |
| approximate-abstracted (counted separately, never as produced) | 0 | 3 | |
| analysis seconds, total | 32,128 | 90,858 | |

Class moves of the same decisions, B0 to B1:

| move | count |
|---|---:|
| produced to quality-approved | 30 |
| quality-approved to quality-approved | 46 |
| produced to produced | 39 |
| refused to refused | 16 |
| refused to approximate-abstracted | 3 |

No decision moved down.

The refusals changed character. In B0 there were 16 heads-up memory refusals at the Workbench 6.5 limit of 6000 MiB.
In B1 there are:

- 7 heads-up memory refusals, all flop cells;
- 6 refusals because the solve reached the 7,200 s limit (`solver-timeout`): 3 turn cells and 3 river cells;
- 3 cells solved with an abstraction and reported as approximate-abstracted: `B:c6:100bb:turn:single-raised:facing-bet`, `B:c6:100bb:river:single-raised:first` and `B:t8:25bb:river:limped:facing-bet`.

So the larger memory limit lets 9 of the 16 heads-up cells start. On the hosted runner, 6 of those 9 do not finish
within 7,200 s. The 7 flop refusals and the 6 timeouts are among the outstanding items of P4 and P5. The 3 preflop
refusals (2 `no-strategy-row`, 1 `strategy-not-trained`) are unchanged.

### Unseen validation set (64 decisions, B1 only; B0 was not run on it)

| | B1 | target |
|---|---:|---|
| produced (exact tree) | 17 / 64 (26.6 %) | >= 95 % |
| quality-approved | 10 / 64 (15.6 %) | >= 75 % |
| quality-approved by street (preflop, flop, turn, river) | 1/16, 3/16, 1/16, 5/16 | 80/75/75/90 % |
| median continuation-fallback share (35 decisions) | 13.6 % | < 15 % |
| not run by design (postflop with 7 or 8 live players; the translator refuses `unsupported-players`) | 13 | |

The unseen set is much harder for the strategy database than the 134-cell sample, and its preflop cells mostly fall
outside the trained rows:

- 22 refusals are `insufficiently-trained`;
- 5 are `no-strategy-row`;
- 3 are `strategy-not-trained`.

The 13 decisions that are not run by design stay in the denominator. This availability figure is therefore not
comparable with the 134-cell figure. The result shows that the 134-cell improvement does not yet generalise to unseen
decisions.

### 62-decision study (own route, by budget)

| budget (deals) | B0 produced | B0 approved | B1 produced | B1 approved | B0 median fallback | B1 median fallback |
|---:|---:|---:|---:|---:|---:|---:|
| 100,000 | 31 | 25 | 31 | 28 | 13.2 % | 6.5 % |
| 250,000 | 47 | 39 | 47 | 43 | 21.8 % | 2.6 % |
| 500,000 | 47 | 38 | 46 | 43 | 14.3 % | 1.6 % |
| 1,000,000 | 38 | 31 | 39 | 38 | 17.9 % | 1.0 % |
| 2,000,000 | 11 | 10 | 11 | 11 | 9.0 % | 0.5 % |
| 4,000,000 | 0 | 0 | 0 | 0 | - | - |

All counts are out of 62 decisions. In B1, 2 own-route entries at budget 100,000 and 2 at budget 500,000 belong to the
two unfinished shards. They are counted as not run, so B1's figures at those budgets are lower bounds. Availability
falls at the larger budgets in both B0 and B1 because the training reaches the table (memory) budget before the requested
deals (`solver-training-incomplete`, mwcli `limitReached`; corrected: an earlier version of this record said "the per-decision
time limit"), not because of a fault. Preflop is 0 of 5 approved at every budget in both runs.

### 2,776-situation matrix (static support classes, not trained)

B0 and B1 are identical: 2,776 cells and 0 moves. The two runs recorded the same hands (fingerprint `3599247c...`):

- exact: 2,631
- approximate: 34
- unsupported: 111

A trained run of the matrix is still outstanding (about 185 machine hours). Produced and quality-approved are not
defined for the static matrix.

### Value stability (reported, not gating; 198 planned decisions, B1)

| street | decisions | PASS | FAIL | NOT RUN |
|---|---:|---:|---:|---:|
| preflop | 87 | 4 | 64 | 19 |
| flop | 38 | 4 | 5 | 29 |
| turn | 36 | 1 | 9 | 26 |
| river | 37 | 1 | 12 | 24 |
| total | 198 | 10 | 90 | 98 |

Multiway values have no uniqueness theorem, so this measures stability, not accuracy. The 98 that are NOT RUN are
not passes. Preflop values are unstable between repeated runs at the benchmark budget (64 of 87 FAIL). That agrees
with the low preflop approval rate and is a finding, not a defect of the measure.

## What this does and does not show

- It shows measured improvements on the same 134 decisions:
  - quality approval 34.3 % to 56.7 %;
  - preflop approval 8.5 % to 43.7 %;
  - median continuation fallback 36.1 % to 23.9 %;
  - 9 heads-up cells now start instead of being refused.
- It does not meet any of the development targets on the 134-cell sample. Availability is 85.8 % against 95 %,
  approval 56.7 % against 75 %, and the median fallback 23.9 % against below 15 %. On the 62-decision study, the
  median fallback is below 15 % at every budget.
- It is not a measure of GTO accuracy. gtoClaim is false and accuracyVerified is false.
