# EightMax Test Workbench 0.37.0, Milestone 6.5: coverage before and after (deliverable 8)

## Summary

This report compares the 134-cell native sample of Milestone 6.4 with Milestone 6.5. The 6.4 results came from the PC with EightMax
5.35. The 6.5 results come from Linux CI with EightMax 5.36, the new postflop routes and the 6.5 default budgets.

| | Total usable |
|---|---:|
| 6.4 PC, before | 72 of 134 |
| 6.5, package T rule | 115 of 134 |
| 6.5, with quality checks (what the enforced default gate shows) | 46 of 134 |

Turn and river go from 0 usable to 16 each under the T rule. With quality checks, turn has 12 and river 16.

**Targets** (preflop 98 %, flop 90 %, turn 80 %, river 80 %):
- Under the T rule, only the turn target is reached.
- With quality checks, no target is reached.

The static matrix of 2776 cells reports exact, precomputed, approximate and unsupported separately: 1974 / 0 / 706 / 96. "Exact" there
is a support class (the line can be solved natively), not a result class.

**Status:** the targets **FAIL** except turn under the T rule. Every 6.5 cell ran; there are 0 NOT RUN cells in the 134-cell CI run.
The 6.5 figures are from Linux CI with 5.36 build `4ad76a7d1c929d0c`, not from the Windows PC and not from the release build
`7f8469d8a33cab7f`.

Sources:
- `docs/COVERAGE-0.37.0-M6.5.md`: section 1 (static matrix), 2.2 to 2.4 (development machine) and 9 (CI, package M2).
- Evidence `evidence/0.37.0-m65/m2-study/b1/cov134-m64/` and `cov134-m65/`.
- 6.4 baseline: `EightMax-0.37.0-Milestone-6.4-Strategy-Coverage-Report.md`.

No GTO accuracy percentage is stated. Percentages below are shares of cells that gave a usable result, not accuracy figures.

## 1. Definitions

- **Usable (package T rule):** a recommendation with class approximate that passed the decision validation, under qualityGate
  `record`. This is the rule 6.4 used.
- **Usable with quality checks:** in addition, no one-run quality check failed (`row-trained`, `visits`, `ev-ci95`,
  `continuation-fallback`, `range-fallback`, `hu-exploitability`). This is what the Workbench shows by default (qualityGate
  `enforce`). A failed check gives `insufficiently-trained` with no recommendation.
- **The 134 cells** are the 6.4 native subset, with the same ids and record keys as the PC file.

## 2. Per street: before and after

Run on GitHub Actions `ubuntu-latest` runners (4 vCPU, 16 GB), study round b1 (run 49079929385), at the final package M2 code.

| Street | Cells | Before: 6.4 PC usable | 6.4 settings on 5.36: usable / with quality | 6.5 defaults: usable (T rule) | 6.5 defaults: with quality checks | Target | Target result |
|---|---:|---:|---|---:|---:|---:|---|
| preflop | 71 | 66 (93.0 %) | 66 / 1 | 68 (95.8 %) | 6 (8.5 %) | 98 % | **FAIL** (T rule and with quality) |
| flop | 22 | 6 (27.3 %) | 6 / 2 | 15 (68.2 %) | 12 (54.5 %) | 90 % | **FAIL** (T rule and with quality) |
| turn | 20 | 0 (0 %) | 4 / 0 | 16 (80.0 %) | 12 (60.0 %) | 80 % | **PASS under the T rule only**; FAIL with quality |
| river | 21 | 0 (0 %) | 5 / 1 | 16 (76.2 %) | 16 (76.2 %) | 80 % | **FAIL** (T rule and with quality) |
| total | 134 | 72 (53.7 %) | 81 / 4 | 115 (85.8 %) | 46 (34.3 %) | - | - |

The 6.4 PC percentages are computed from the counts in the 6.4 report. The 6.5 percentages are from COVERAGE 9.2.

Settings:
- **6.4 settings:** 20,000 deals per stage, one retry at 100,000, 2,000 EV samples, 1024 MiB, 1 thread.
- **6.5 defaults:**
  - preflop 500,000 and postflop 200,000 deals per stage, 200,000 EV samples, with budget step-down at the table limit;
  - MCCFR 2048 MiB, 1 thread;
  - heads-up DCFR 6000 MiB (the hardware rule of a 16 GB PC) and 4 threads, target 0.5 % of the pot, at most 1000 iterations.

The before and after columns differ in platform, solver version and machine, so this is not a controlled A/B comparison (COVERAGE 2.1).
The column "6.4 settings on 5.36" separates the effect of the new routes from the effect of the new budgets.

### 2.1 Outcomes at the 6.5 defaults (COVERAGE 9.2)

| Street | Usable, quality checks pass | Usable, a quality check failed | Refused |
|---|---:|---:|---|
| preflop | 6 | 62 | 2 `no-strategy-row`, 1 `strategy-not-trained` |
| flop | 12 | 3 | 7 `hu-memory-refused` |
| turn | 12 | 4 | 4 `hu-memory-refused` |
| river | 16 | 0 | 5 `hu-memory-refused` |

By route (usable T rule / with quality, of cells):

| Route | Usable (T rule) | With quality checks | Cells |
|---|---:|---:|---:|
| preflop-mccfr | 68 | 6 | 71 |
| mw-mccfr-postflop | 13 | 6 | 13 |
| hu-dcfr | 34 | 34 | 50 |

Failed checks over the 134 cells:

| Check | 6.5 defaults | 6.4 settings on 5.36 |
|---|---:|---:|
| `ev-ci95` | 64 | 76 |
| `continuation-fallback` | 53 | 66 |
| `range-fallback` | not listed | 6 |
| `row-trained` | 3 | 5 |

Heads-up memory refusals are labelled and never substituted. 16 cells at the 6.5 defaults: the DCFR flop needs an estimated 6819.2 to
22,668.7 MiB, above 6000 MiB. From 8362.2 MiB the estimate is also above the solver guard maximum of 8192 MiB, so the engine cannot
solve those cells at any setting.

### 2.2 Why preflop "with quality" is low

At the 6.4 settings (20,000 deals, 2,000 EV samples), 82 of 84 results that ran fail a one-run check, mostly `ev-ci95` (COVERAGE 2.2).
At the 6.5 defaults, 62 of 68 usable preflop results still fail a check. Under the enforced gate they are `insufficiently-trained`.
This is measured undertraining, not a regression of the translation: 54 of 54 preflop specs trained once at 20,000 deals have the
SHA-256 the 6.4 PC recorded.

## 3. Static coverage matrix (no training)

`tools/coverage-matrix-0370m65.cjs`, 2776 cells played on the real simulator table, every one reconstructed (8 cross-check fields) and
replayed: replay ok 2776, cross-check ok 2776, error 0 (COVERAGE 1.3).

Important: the matrix was built with the recorded capabilities of 5.36 build `ef359583d4288fdc`, which has **no `huSolver`**. On it,
heads-up postflop cells count as "approximate (opt-in only)". With an engine that lists `huSolver`, which the release build does,
667 heads-up cells would translate on the DCFR route. The matrix states this as a static count only.

### 3.1 Totals, each class separately

| Cells | Exact (support) | of which also an exact chart | Precomputed only | Approximate (opt-in only) | Unsupported | Error |
|---:|---:|---:|---:|---:|---:|---:|
| 2776 | 1974 | 379 | 0 | 706 | 96 | 0 |

What the default Workbench path returns (no opt-in):

| Precomputed (chart answers) | Trained (approximate or insufficiently-trained after the checks) | Unsupported (opt-in only, or refused) | Error |
|---:|---:|---:|---:|
| 379 | 1595 | 802 | 0 |

### 3.2 By street

| Street | Cells | Exact | (also chart) | Precomputed | Approximate | Unsupported |
|---|---:|---:|---:|---:|---:|---:|
| preflop | 1654 | 1590 | 379 | 0 | 34 | 30 |
| flop | 432 | 136 | 0 | 0 | 258 | 38 |
| turn | 308 | 100 | 0 | 0 | 194 | 14 |
| river | 382 | 148 | 0 | 0 | 220 | 14 |

### 3.3 The 1034 cells of 6.4: 6.4 class against 6.5 class

The 6.4 report gave these cells 1024 exact, 4 approximate only and 6 unsupported.

| Transition | Cells |
|---|---:|
| native-ok (6.4) -> exact (6.5) | 826 |
| native-ok (6.4) -> approximate (6.5) | 198 |
| not-exact (6.4) -> unsupported (6.5) | 6 |
| not-exact (6.4) -> approximate (6.5) | 4 |

The 198 are heads-up postflop. 6.4 solved them with a preflop root; 6.5 routes them to `hu-dcfr`, which the matrix engine lacked.

### 3.4 Unsupported: reasons (COVERAGE 1.3)

| Code | Cells | Reason |
|---|---:|---|
| `unsupported-players` | 36 | 7 or 8 live seats postflop (a postflop root takes at most 6) |
| `unsupported-cash-feature` | 26 + 2 | straddles other than 2 bb; rake without no-flop-no-drop |
| `engine-feature-missing` | 26 | heads-up postflop that the labelled MCCFR fallback cannot answer either (ICM postflop, 3/5/10 bb straddle, flop-drop rake) |
| `unsupported-size` | 4 | preflop raise war: the raise list already holds 5 sizes |
| `unsupported-ante-side-pot` | 2 | an individual ante paid short |

Not produced by the simulator: 5 dimensions, listed as unsupported with their code location. NOT RUN: rake caps by number of players.
The simulator supports it, but the scenario recorder does not record such hands.

## 4. Development-machine results (package C, earlier builds)

These are kept for completeness, because the engines and settings differ from section 2.
- **6.4 settings, 5.36 `ef359583d4288fdc`** (no `huSolver`): 79 usable by the T rule, 2 with quality checks. 50 heads-up cells were
  NOT RUN on that build (COVERAGE 2.2).
- **50 heads-up cells on the S2 build `5a3e3ca9760c913f` at 1024 MiB:** 2 usable. 42 were refused by the DCFR memory estimate
  (COVERAGE 2.4).
- Section 2 supersedes both runs. That CI run used the final package M2 code with the 6000 MiB heads-up memory and had 0 NOT RUN.

## 5. NOT RUN and limitations

- Fallback influence before and after (COVERAGE 9.6) is in the Mathematical report, section 7.
- None of the 134-cell runs used the Windows PC, the release build `7f8469d8a33cab7f`, or 5.35 under the 6.5 routing. The before
  column is the 6.4 PC file.
- The labelled heads-up MCCFR comparison rows (`--hu-mw-fallback`) for the 134 cells: NOT RUN.
- Seed stability: NOT RUN (one seed per cell). Budget stability does not run in the 134-cell sample.
- The wall times on CI runners are not comparable with each other (different CPU models per job).
