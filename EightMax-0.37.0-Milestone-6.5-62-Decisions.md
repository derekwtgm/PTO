# EightMax Test Workbench 0.37.0, Milestone 6.5: the 62 decisions (deliverable 9)

## Summary

The 62 decisions are the native coverage cells that Milestone 6.4 refused on the PC, at both 20,000 and 100,000 deals, with no
recommendation. Milestone 6.5 ran all of them on GitHub Actions on their 6.5 route at six budgets: 978 entries, 0 NOT RUN.

The 6.5 routes are: preflop-rooted for preflop decisions, the linked postflop root for 3-live postflop decisions, and heads-up DCFR for
heads-up postflop decisions.

| Result | Decisions of 62 |
|---|---:|
| Usable by the package T rule at some budget | **47** |
| Usable with quality checks, which the Workbench shows by default | **40** |
| Never usable with quality checks | 22 |

The 40 decisions usable with quality checks are 32 heads-up DCFR, 8 postflop-rooted and **0** preflop-rooted.

The 22 decisions never usable with quality checks fall into three groups:
- 5 preflop decisions: no trained row, a uniform average, or a failed quality check at every budget.
- 12 heads-up decisions: the DCFR flop does not fit the 6000 MiB memory of the 16 GB PC rule, and 11 of them exceed the solver's
  8192 MiB maximum.
- 5 multiway decisions: a failed `continuation-fallback` or `ev-ci95` check at every budget.

At the 4096 MiB memory argument, no entry at 4,000,000 deals fits in the engine's table.

**Status:** complete on Linux CI with 5.36 build `4ad76a7d1c929d0c`.
- NOT RUN: Windows; the release build `7f8469d8a33cab7f`; seed stability.
- Open questions: why 5.35 stops at 731,132 deals; the 3600 s DCFR solve cap, which 4 entries hit.

Sources:
- `docs/DECISIONS62-0.37.0-M6.5.md` (package M2) and evidence `evidence/0.37.0-m65/decisions62/` (`decisions62.jsonl.gz`,
  `decisions62-report.json`, `decisions62.md`).
- `docs/COVERAGE-0.37.0-M6.5.md` 3.1 (the 62 cells and the 47 / 10 / 5 reconciliation).
- 6.4 baseline: the 6.4 coverage report (62 refusals of 134).

No GTO accuracy percentage is stated. Every result carries `gtoClaim: false` and `accuracyVerified: false`.

## 1. The 62 decisions

The cells are in `tests/fixtures/m65/coverage/cells62.json`, taken from the 6.4 PC run. On the PC, 57 were refused `no-strategy-row`
and 5 `strategy-not-trained`. Split by the hero-row flags of the PC's last attempt at 100,000 deals (COVERAGE 3.1):
- 47 "no row": no stored row;
- 10 "empty row": a stored row without an average;
- 5 "uniform": the stored average is exactly the uniform start.

| Street | Live seats | Decisions |
|---|---:|---:|
| preflop | 2 | 5 |
| flop | 2 | 12 |
| flop | 3 | 4 |
| turn | 2 | 16 |
| turn | 3 | 4 |
| river | 2 | 16 |
| river | 3 | 5 |

## 2. How the study was run

- **Where:** GitHub Actions `ubuntu-latest` (4 vCPU, 16 GB per job), in two rounds combined by entry key:
  - round b1, run 49079929385: the postflop-rooted and hu-dcfr rows were kept;
  - round b2, run 49099117350: the preflop-rooted and hu-mccfr rows were re-run after two tool faults of b1 were fixed in commit
    `5f81eca`.
- **Integrity:** every shard checked the SHA-256 of both engines and of the tree archive before running.
- **Engines:**
  - 5.36 build `4ad76a7d1c929d0c`, SHA-256 `922ed2fb...0b68`;
  - 5.35 build `2e68f567199245a4`, used for the limit checks.
- **Studies:**
  - preflop-rooted (all 62): the 6.4 tree for the whole hand;
  - postflop-rooted (13 three-live decisions): the linked analysis;
  - hu-dcfr (44 heads-up postflop decisions);
  - hu-mccfr (the same 44): a labelled comparison row, never counted as hu-dcfr.
- **Budgets:** 100,000, 250,000, 500,000, 1,000,000, 2,000,000 and 4,000,000 deals. For hu-dcfr the budget is the deals of the MCCFR
  stages before the heads-up street; the DCFR stages run to the target.
- **Settings:**
  - MCCFR: 1 thread, 4096 MiB;
  - DCFR: 4 threads, 6000 MiB, `maxIter` 1000, target 0.5 % of the pot, `checkEvery` 10;
  - 200,000 EV samples;
  - at most 7200 s per entry;
  - linked studies use `budgetStepDown false`, so each entry measures the budget it names.

## 3. Results

### 3.1 Entries by study and budget (DECISIONS62 2.1)

| Study @ budget | Entries | Usable (T rule) | With quality checks | Table limit reached |
|---|---:|---:|---:|---:|
| preflop-rooted @ 100k / 250k / 500k / 1M / 2M / 4M | 62 each | 0 / 6 / 9 / 9 / 2 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 19 / 55 / 62 |
| postflop-rooted @ 100k / 250k / 500k / 1M / 2M / 4M | 13 each | 13 / 13 / 13 / 13 / 6 / 0 | 7 / 7 / 6 / 7 / 5 / 0 | 0 / 0 / 0 / 0 / 7 / 13 |
| hu-dcfr @ 100k / 250k / 500k / 1M / 2M / 4M | 44 each | 18 / 32 / 32 / 24 / 5 / 0 | 18 / 32 / 32 / 24 / 5 / 0 | 0 / 0 / 0 / 11 / 39 / 44 |
| hu-mccfr (comparison) @ 100k / 250k / 500k / 1M / 2M / 4M | 44 each | 30 / 43 / 44 / 32 / 5 / 0 | 24 / 38 / 39 / 30 / 5 / 0 | 0 / 0 / 0 / 11 / 39 / 44 |

Every entry ran: 0 NOT RUN.

### 3.2 Decisions usable at some budget (DECISIONS62 2.2)

| Study | Decisions | Usable (T rule) | With quality checks | First budget usable with quality |
|---|---:|---:|---:|---|
| preflop-rooted | 62 | 11 | 0 | - |
| postflop-rooted | 13 | 13 | 8 | 100k: 7, 2M: 1 |
| hu-dcfr | 44 | 32 | 32 | 100k: 18, 250k: 14 |
| hu-mccfr (comparison) | 44 | 44 | 39 | 100k: 24, 250k: 15 |

### 3.3 On the 6.5 route, per street (DECISIONS62 2.3)

| Street | Decisions | Usable (T rule) | With quality checks | Never usable with quality |
|---|---:|---:|---:|---:|
| preflop | 5 | 2 | 0 | 5 |
| flop | 16 | 13 | 11 | 5 |
| turn | 20 | 16 | 13 | 7 |
| river | 21 | 16 | 16 | 5 |
| total | 62 | **47** | **40** | 22 |

Across every study, including the hu-mccfr comparison rows: 59 usable by the T rule and 48 with quality checks. Eight heads-up
decisions are usable with quality checks only in the hu-mccfr comparison, because their DCFR flop does not fit 6000 MiB.

### 3.4 Why entries are not usable (all entries; DECISIONS62 2.4)

| Reason | Entries |
|---|---:|
| preflop-rooted: table limit reached | 136 |
| preflop-rooted: the hero hand has a key but no stored row | 135 |
| hu-dcfr / hu-mccfr: table limit reached | 94 / 94 |
| preflop-rooted: stored row without an average | 51 |
| hu-dcfr: the DCFR flop needs more than the memory argument and the 8192 MiB guard maximum (refused before allocating) | 39 |
| postflop-rooted: table limit reached | 20 |
| preflop-rooted: the stored average is exactly uniform | 13 |
| hu-dcfr / hu-mccfr: a stage range has a uniform-fallback share above 0.25 | 12 / 12 |
| hu-dcfr: `solver-timeout` (3600 s DCFR solve cap) | 4 |
| hu-dcfr: the DCFR flop needs more than the 6000 MiB memory argument (below the guard maximum) | 4 |
| other (no key, children never visited, node never visited, hu-mccfr empty or uniform rows) | 15 |

## 4. Per decision (6.5 route)

These columns are copied from DECISIONS62 section 3:
- "First usable (T)" and "first with quality" are budgets.
- Wall time and peak RSS are those of the entry shown: the first entry usable with quality checks, else the first usable entry, else
  the largest budget that ran without the table limit.
- Peak RSS of hu-dcfr rows includes the DCFR stages.
- DCFR gives iterations and exploitability in % of the pot, per stage.

The `error` rows are the 12 heads-up decisions refused by the DCFR memory estimate. Their estimates for the flop stage range from
6773 MiB (`B:c8:100bb:flop:3bet:facing-bet` at 100k) to 22,668.7 MiB.

| Decision | Street | Live | PC 6.4 code | Route | First usable (T) | First with quality | Wall s | Peak RSS MiB | DCFR iterations, exploitability % of pot | Quality class |
|---|---|---:|---|---|---|---|---:|---:|---|---|
| `C:t8:25bb:facing-3bet` | preflop | 2 | no-strategy-row | preflop-rooted | never | never | 83.8 | 2073.9 | - | insufficiently-trained |
| `C:t8:25bb:facing-4bet` | preflop | 2 | strategy-not-trained | preflop-rooted | never | never | 85.6 | 2305.0 | - | insufficiently-trained |
| `B:t8:25bb:flop:3bet:facing-bet` | flop | 2 | no-strategy-row | hu-dcfr | 100k | 100k | 50.9 | 785.8 | flop 50 it, 0.342 | approximate |
| `B:t8:25bb:flop:4bet:first` | flop | 2 | no-strategy-row | hu-dcfr | 250k | 250k | 21.5 | 662.0 | flop 20 it, 0.329 | approximate |
| `B:t8:25bb:flop:limped:facing-bet` | flop | 2 | no-strategy-row | hu-dcfr | 100k | 100k | 1566.6 | 5989.1 | flop 180 it, 0.481 | approximate |
| `B:t8:25bb:flop:multiway:first` | flop | 3 | strategy-not-trained | postflop-rooted | 100k | 100k | 7.2 | 224.8 | - | approximate |
| `B:t8:25bb:turn:single-raised:facing-bet` | turn | 2 | no-strategy-row | hu-dcfr | 100k | 100k | 508.7 | 3022.2 | flop 130 it, 0.442; turn 110 it, 0.431 | approximate |
| `B:t8:25bb:turn:3bet:first` | turn | 2 | no-strategy-row | hu-dcfr | 100k | 100k | 86.5 | 2478.4 | flop 50 it, 0.451; turn 50 it, 0.341 | approximate |
| `B:t8:25bb:turn:4bet:facing-bet` | turn | 2 | no-strategy-row | hu-dcfr | 250k | 250k | 26.0 | 662.0 | flop 20 it, 0.212; turn 20 it, 0.282 | approximate |
| `B:t8:25bb:turn:limped:first` | turn | 2 | no-strategy-row | hu-dcfr | 100k | 100k | 1935.5 | 5119.5 | flop 180 it, 0.493; turn 120 it, 0.477 | approximate |
| `B:t8:25bb:turn:multiway:facing-bet` | turn | 3 | no-strategy-row | postflop-rooted | 100k | never | 15.7 | 224.9 | - | insufficiently-trained |
| `B:t8:25bb:river:single-raised:first` | river | 2 | no-strategy-row | hu-dcfr | 100k | 100k | 938.3 | 4788.7 | flop 130 it, 0.452; turn 80 it, 0.471; river 70 it, 0.404 | approximate |
| `B:t8:25bb:river:3bet:facing-bet` | river | 2 | no-strategy-row | hu-dcfr | 100k | 100k | 92.1 | 2481.4 | flop 50 it, 0.327; turn 40 it, 0.385; river 40 it, 0.313 | approximate |
| `B:t8:25bb:river:4bet:first` | river | 2 | no-strategy-row | hu-dcfr | 250k | 250k | 24.8 | 662.0 | flop 20 it, 0.489; turn 20 it, 0.218; river 10 it, 0.246 | approximate |
| `B:t8:25bb:river:limped:facing-bet` | river | 2 | no-strategy-row | hu-dcfr | never | never | 81.5 | 2464.8 | flop None it, - | error |
| `B:t8:25bb:river:multiway:first` | river | 3 | no-strategy-row | postflop-rooted | 100k | 100k | 9.7 | 224.5 | - | approximate |
| `C:t6:25bb:facing-3bet` | preflop | 2 | no-strategy-row | preflop-rooted | never | never | 88.1 | 2101.0 | - | insufficiently-trained |
| `C:t6:25bb:facing-4bet` | preflop | 2 | no-strategy-row | preflop-rooted | 250k | never | 22.7 | 671.8 | - | insufficiently-trained |
| `B:t6:25bb:flop:3bet:facing-bet` | flop | 2 | no-strategy-row | hu-dcfr | 100k | 100k | 37.6 | 779.1 | flop 50 it, 0.374 | approximate |
| `B:t6:25bb:flop:4bet:first` | flop | 2 | no-strategy-row | hu-dcfr | 250k | 250k | 26.7 | 671.8 | flop 20 it, 0.220 | approximate |
| `B:t6:25bb:flop:multiway:first` | flop | 3 | no-strategy-row | postflop-rooted | 100k | 100k | 9.3 | 228.1 | - | approximate |
| `B:t6:25bb:turn:single-raised:facing-bet` | turn | 2 | no-strategy-row | hu-dcfr | 100k | 100k | 1010.2 | 2927.0 | flop 190 it, 0.496; turn 90 it, 0.434 | approximate |
| `B:t6:25bb:turn:3bet:first` | turn | 2 | no-strategy-row | hu-dcfr | 100k | 100k | 51.6 | 1506.4 | flop 40 it, 0.484; turn 40 it, 0.458 | approximate |
| `B:t6:25bb:turn:4bet:facing-bet` | turn | 2 | no-strategy-row | hu-dcfr | 250k | 250k | 22.9 | 671.8 | flop 10 it, 0.309; turn 10 it, 0.021 | approximate |
| `B:t6:25bb:turn:limped:first` | turn | 2 | no-strategy-row | hu-dcfr | 100k | 100k | 2447.4 | 5431.7 | flop 320 it, 0.490; turn 120 it, 0.483 | approximate |
| `B:t6:25bb:turn:multiway:facing-bet` | turn | 3 | no-strategy-row | postflop-rooted | 100k | 2M | 336.3 | 3007.9 | - | approximate |
| `B:t6:25bb:river:single-raised:first` | river | 2 | no-strategy-row | hu-dcfr | 100k | 100k | 315.2 | 2759.7 | flop 120 it, 0.499; turn 100 it, 0.420; river 80 it, 0.429 | approximate |
| `B:t6:25bb:river:3bet:facing-bet` | river | 2 | no-strategy-row | hu-dcfr | 100k | 100k | 95.0 | 1505.1 | flop 60 it, 0.405; turn 40 it, 0.480; river 40 it, 0.383 | approximate |
| `B:t6:25bb:river:4bet:first` | river | 2 | no-strategy-row | hu-dcfr | 250k | 250k | 37.1 | 671.6 | flop 20 it, 0.171; turn 20 it, 0.166; river 20 it, 0.139 | approximate |
| `B:t6:25bb:river:limped:facing-bet` | river | 2 | no-strategy-row | hu-dcfr | 100k | 100k | 2654.4 | 5431.6 | flop 280 it, 0.486; turn 130 it, 0.441; river 130 it, 0.434 | approximate |
| `B:t6:25bb:river:multiway:first` | river | 3 | no-strategy-row | postflop-rooted | 100k | 100k | 9.9 | 228.3 | - | approximate |
| `C:c8:100bb:facing-4bet` | preflop | 2 | no-strategy-row | preflop-rooted | 250k | never | 73.6 | 1414.2 | - | insufficiently-trained |
| `B:c8:100bb:flop:3bet:facing-bet` | flop | 2 | no-strategy-row | hu-dcfr | never | never | 101.3 | 3133.3 | flop None it, - | error |
| `B:c8:100bb:flop:4bet:first` | flop | 2 | no-strategy-row | hu-dcfr | 250k | 250k | 210.6 | 2678.6 | flop 60 it, 0.363 | approximate |
| `B:c8:100bb:flop:multiway:first` | flop | 3 | strategy-not-trained | postflop-rooted | 100k | never | 17.2 | 434.9 | - | insufficiently-trained |
| `B:c8:100bb:turn:single-raised:facing-bet` | turn | 2 | no-strategy-row | hu-dcfr | never | never | 101.0 | 3133.3 | flop None it, - | error |
| `B:c8:100bb:turn:3bet:first` | turn | 2 | no-strategy-row | hu-dcfr | 250k | 250k | 1963.4 | 5421.3 | flop 170 it, 0.493; turn 90 it, 0.497 | approximate |
| `B:c8:100bb:turn:4bet:facing-bet` | turn | 2 | no-strategy-row | hu-dcfr | 250k | 250k | 482.5 | 2215.2 | flop 90 it, 0.453; turn 60 it, 0.400 | approximate |
| `B:c8:100bb:turn:limped:first` | turn | 2 | no-strategy-row | hu-dcfr | never | never | 62.3 | 2554.9 | flop None it, - | error |
| `B:c8:100bb:turn:multiway:facing-bet` | turn | 3 | no-strategy-row | postflop-rooted | 100k | never | 20.8 | 434.9 | - | insufficiently-trained |
| `B:c8:100bb:river:single-raised:first` | river | 2 | no-strategy-row | hu-dcfr | never | never | 106.3 | 3133.3 | flop None it, - | error |
| `B:c8:100bb:river:3bet:facing-bet` | river | 2 | no-strategy-row | hu-dcfr | 100k | 100k | 841.9 | 3297.3 | flop 190 it, 0.490; turn 120 it, 0.453; river 70 it, 0.493 | approximate |
| `B:c8:100bb:river:4bet:first` | river | 2 | no-strategy-row | hu-dcfr | 250k | 250k | 170.9 | 2675.9 | flop 70 it, 0.452; turn 70 it, 0.464; river 50 it, 0.406 | approximate |
| `B:c8:100bb:river:limped:facing-bet` | river | 2 | no-strategy-row | hu-dcfr | never | never | 61.3 | 2555.0 | flop None it, - | error |
| `B:c8:100bb:river:multiway:first` | river | 3 | no-strategy-row | postflop-rooted | 100k | 100k | 21.7 | 434.9 | - | approximate |
| `B:c6:100bb:flop:3bet:facing-bet` | flop | 2 | no-strategy-row | hu-dcfr | 250k | 250k | 1172.1 | 4171.6 | flop 160 it, 0.479 | approximate |
| `B:c6:100bb:flop:4bet:first` | flop | 2 | no-strategy-row | hu-dcfr | 250k | 250k | 287.2 | 2222.0 | flop 70 it, 0.454 | approximate |
| `B:c6:100bb:flop:limped:facing-bet` | flop | 2 | no-strategy-row | hu-dcfr | never | never | 66.0 | 2554.9 | flop None it, - | error |
| `B:c6:100bb:flop:multiway:first` | flop | 3 | strategy-not-trained | postflop-rooted | 100k | never | 19.0 | 434.8 | - | insufficiently-trained |
| `B:c6:100bb:turn:single-raised:facing-bet` | turn | 2 | no-strategy-row | hu-dcfr | never | never | 114.2 | 3133.5 | flop None it, - | error |
| `B:c6:100bb:turn:3bet:first` | turn | 2 | no-strategy-row | hu-dcfr | 100k | 100k | 917.7 | 3297.3 | flop 170 it, 0.484; turn 100 it, 0.423 | approximate |
| `B:c6:100bb:turn:4bet:facing-bet` | turn | 2 | no-strategy-row | hu-dcfr | 250k | 250k | 215.5 | 2694.3 | flop 70 it, 0.464; turn 60 it, 0.475 | approximate |
| `B:c6:100bb:turn:limped:first` | turn | 2 | no-strategy-row | hu-dcfr | never | never | 78.6 | 2554.9 | flop None it, - | error |
| `B:c6:100bb:turn:multiway:facing-bet` | turn | 3 | no-strategy-row | postflop-rooted | 100k | never | 25.8 | 434.9 | - | insufficiently-trained |
| `B:c6:100bb:river:single-raised:first` | river | 2 | no-strategy-row | hu-dcfr | never | never | 94.2 | 3133.1 | flop None it, - | error |
| `B:c6:100bb:river:3bet:facing-bet` | river | 2 | no-strategy-row | hu-dcfr | 100k | 100k | 1285.7 | 3294.6 | flop 180 it, 0.497; turn 100 it, 0.442; river 90 it, 0.472 | approximate |
| `B:c6:100bb:river:4bet:first` | river | 2 | no-strategy-row | hu-dcfr | 250k | 250k | 207.8 | 2781.0 | flop 110 it, 0.477; turn 60 it, 0.469; river 40 it, 0.370 | approximate |
| `B:c6:100bb:river:limped:facing-bet` | river | 2 | no-strategy-row | hu-dcfr | never | never | 66.4 | 2554.9 | flop None it, - | error |
| `B:c6:100bb:river:multiway:first` | river | 3 | no-strategy-row | postflop-rooted | 100k | 100k | 16.5 | 435.0 | - | approximate |
| `C:t8:25bb:flop-facing-jam` | flop | 2 | strategy-not-trained | hu-dcfr | 100k | 100k | 1308.0 | 4788.9 | flop 160 it, 0.480 | approximate |
| `C:c8:100bb:rake:flop-facing-bet` | flop | 2 | no-strategy-row | hu-dcfr | never | never | 89.7 | 3061.6 | flop None it, - | error |
| `C:c6:100bb:rake:river-multiway-facing-bet` | river | 3 | no-strategy-row | postflop-rooted | 100k | 100k | 15.6 | 437.6 | - | approximate |

## 5. Budget stability (one seed per entry; DECISIONS62 4)

`checkBudgetStability` compares budgets B and 2B where both entries are usable: the largest frequency change, threshold 0.05.

| Study | PASS | FAIL |
|---|---:|---:|
| preflop-rooted | 8 | 7 |
| postflop-rooted | 25 | 7 |
| hu-dcfr | 29 | 32 |
| hu-mccfr (comparison) | 25 | 55 |

The MCCFR answers to heads-up spots move with the budget more often than the DCFR answers do. Seed stability is NOT RUN, because there
is one seed per entry.

## 6. Time, memory and fallback (DECISIONS62 5 and 6)

| Study | Entries | Wall s min / median / max | Peak RSS MiB min / median / max |
|---|---:|---|---|
| preflop-rooted | 372 | 3.6 / 69.2 / 167.3 | 224.7 / 2298.8 / 3500.9 |
| postflop-rooted | 78 | 7.2 / 90.0 / 336.3 | 224.5 / 1673.2 / 3453.2 |
| hu-dcfr | 264 | 5.1 / 105.7 / 3697.5 | including the DCFR stages: 319.7 / 3169.8 / 5989.1 |
| hu-mccfr | 264 | 5.4 / 80.2 / 181.9 | 224.5 / 2202.8 / 3453.2 |

DCFR stages that ran:
- Flop: 123 stages, 10 / 90 / 320 iterations (min / median / max), 1.4 / 197.2 / 2897.3 s.
- Turn: 90 stages, at most 140 iterations and 5.9 s.
- River: 44 stages, at most 130 iterations and 0.07 s.
- Every DCFR stage that ran reached the 0.5 % target.
- 4 entries stopped at the 3600 s solve cap: `B:c6:100bb:flop:3bet:facing-bet` and `B:c8:100bb:turn:3bet:first`, each at 100k and 1M.
  The same decisions solved at 250k and 500k.

Fallback:
- Continuation (EV) fallback share of the hero node: measured in 250 entries, largest 1.0, 52 entries at or above 0.25 (FAIL).
  - preflop-rooted: median 0.9868;
  - postflop-rooted: median 0.1375;
  - hu-mccfr: median 0.0012.
- Largest stage-range fallback: 0.511, with 24 of 398 entries above 0.25.

## 7. The table limit (DECISIONS62 7)

| Spot | Memory | 5.35 deals reached | 5.36 deals reached |
|---|---:|---:|---:|
| first integration | 2048 MiB | 731,132 (limit) | 1,178,385 (limit, 2^24 rows) |
| first integration | 4096 MiB | 1,528,538 (limit) | 2,000,000 (completed) |
| `C:c8:100bb:facing-4bet` | 2048 MiB | 303,613 (limit) | 355,513 (limit) |
| `C:c8:100bb:facing-4bet` | 4096 MiB | 642,366 (limit) | 757,618 (limit, 2^25 rows) |

- 5.36 reaches 1.17 to 1.61 times the deals of 5.35 at the same memory.
- On 5.36 the limit is a power-of-two row count set by the memory argument.
- Why 5.35 stops at 731,132 deals is **not determined**. An instrumented run is NOT RUN, and an earlier explanation was withdrawn.
- At 4096 MiB, **4,000,000 deals never fit**: every 4M entry of every study reached the limit.
- 2,000,000 deals fit for 5 of 44 heads-up, 6 of 13 postflop-rooted and 7 of 62 preflop-rooted decisions.

## 8. What the study shows (measured; no accuracy claim)

- **The 6.4 preflop-rooted approach does not answer these decisions with quality checks at any budget:** 0 of 62. One preflop tree
  rarely reaches the postflop hero nodes. The table limit stops most trees from 1,000,000 deals.
- **The new routes answer most of them:**
  - hu-dcfr: 32 of 44 with quality checks (18 at 100,000 deals, 14 more at 250,000);
  - postflop-rooted: 8 of 13.
- **Preflop decisions remain open:**
  - `C:t8:25bb:facing-3bet`, `C:t6:25bb:facing-3bet` and `C:t8:25bb:facing-4bet` are never usable.
  - `C:t6:25bb:facing-4bet` and `C:c8:100bb:facing-4bet` are usable by the T rule but fail a quality check at every budget.
- **Memory is the limit for the remaining heads-up decisions.**
  - 12 decisions need a DCFR flop of 6773 to 22,668.7 MiB, above the 6000 MiB of the 16 GB PC rule.
  - 11 of them are also above the solver guard maximum of 8192 MiB, so this engine cannot solve them at any memory setting.
  - All are refused before allocation and labelled.

## 9. NOT RUN and open items

- Windows: NOT RUN (Linux runners only). The Windows release validation of the RC2 ZIP (run 49566816623) and the 5.36 Windows CI
  (branch eightmax-5.36) do not run this study, so they do not change this item.
- The release build `7f8469d8a33cab7f`: NOT RUN. The study used `4ad76a7d1c929d0c`; packages S3 and S4 show that the release build
  gives the same bytes on the outputs they compared.
- 4,000,000 deals above 4096 MiB: NOT RUN.
- Seed stability: NOT RUN.
- The cause of the 5.35 limit at 731,132 deals: not determined.
- The 3600 s DCFR solve cap is too short for 4 entries. No sufficient value has been measured (open issue).
- The 12 heads-up decisions above 6000 MiB: refused by the engine; they need more memory or a different abstraction.
