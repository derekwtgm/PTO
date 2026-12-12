# EightMax Test Workbench 0.37.0 Milestone 6.4 - Development Log

This log is the checkpoint of Milestone 6.4 (native solver integration and decision validation). Each entry says what was done,
where the evidence is and what comes next, so the work can resume from the branch alone. Results are reported only when a run has
produced them.

## Starting point

| item | value |
|---|---|
| branch | `workbench-0370-milestone-6.4`, created from `workbench-0370-milestone-6.3` at `bd58a3bd` |
| previous release | `EightMax-Test-Workbench-0.37.0-Milestone-6.3.zip`, SHA-256 `9c2d82436d2128357b3865316766fada9a5f64ca4d14c84eed452eb69cb5acf5` (final CI run 48689053177) |
| solver repository | `derekwtgm/pie`, branch `ccr-41954eea-d8hzru`, head `391449c` |
| latest stable solver | EightMax 5.35, build `2e68f567199245a4` (build commit `c70092b`), archive `release-5.35/EightMax-Windows-5.35.zip` SHA-256 `62a8789ae4afeecdd7bb9dd3f065a0494c75be374d51c2fa5f207d7d9bc75a21` (103,834,382 bytes) |
| 5.35 `mwcli.exe` | SHA-256 `621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841`, 4,821,504 bytes |
| rollback solver | EightMax 5.1 `native/mwcli.exe`, SHA-256 `b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72`, build `7d08acc7eb4577ee`, kept byte-identical |

## Plan

| priority | change | state |
|---|---|---|
| P1 | Solver assessment: 5.35 source, build, validation records, strategy coverage, compatibility, identity | findings gathered (container), report to write |
| P2 | Native solver interface for offline hand analysis: recorded hands, HandLedger reconstruction, 5.35 spec translation, mwcli bridge with limits and cancellation, precomputed-strategy source, independent action validator, result format with source labels | in progress |
| P3 | First integration test: 8-max tournament, 25 BB, 0.5/1, ante 0.1, pot 2.3, hero BB facing a raise; Workbench path vs standalone solver path | planned |
| P4 | Expanded offline validation and coverage report (6/8-max, tournament/cash, all positions, 5-100 BB, all streets, HU/multiway, all-in, 3/4-bet, ICM) | planned |
| P5 | Solver Analysis section in the Workbench | planned |
| P6 | Performance and fault tests (crash, timeout, missing files, invalid hands, corrupt responses) | planned |
| R | Package, CI (Linux, Windows analysis jobs, 6.3 regression matrix, Defender), reports, publication | planned |

## Design decisions (development checkpoint 1)

1. **Solver integrated:** EightMax 5.35. Its native engine source is unchanged since 5.34 (the PC-validated build, 558 passed); 5.35
   changed only JavaScript chart libraries. Its Linux `mwcli` built here from the 5.35 source reproduces the solver's own
   reproducible-build record (`28c32ebe…6e58`), and on three specs the 5.1 and 5.35 engines give byte-identical states, node output and
   EV bits (container, Linux).
2. **Packaging:** the Windows package stays standalone. Only `mwcli.exe` of 5.35 is bundled (`solvers/eightmax-5.35/`), with the chart
   files it needs, pinned by SHA-256. `EightMax.exe`, `eqtime.exe` and `gpustress.exe` are not bundled. The 5.1 `native/mwcli.exe` stays
   as the rollback. The packager allows exactly this one new program at exactly this path and hash.
3. **Isolation:** analysis is offline replay only. The solver is started only by a Node-side bridge used by the analysis tool and its
   local analysis service; no gameplay, input, capture, simulator or host module references it; native decision execution stays
   disabled; the emergency stop and the input path are untouched; no C# change.
4. **Source labels:** `native-calculation` (mwcli computed this exact recorded line), `precomputed-strategy` (an exact match in a pinned
   chart), `approximation` (only on explicit request), and `unsupported` with a reason. No nearest strategy is substituted silently.
5. **Reproducibility:** fixed seeds and deal counts; the spec, state, node output and EV bits are hashed in every result.

Next: implement P2 modules and tests in the development tree, then the first integration test.

## Checkpoint 2 - 12 December 2026: Windows CI evidence for the bundled solver and the process bridge

| Run | What | Result |
|---|---|---|
| [48902124622](https://github.com/derekwtgm/PTO/actions/runs/48902124622) | probe: bundled 5.35 `mwcli.exe` on Windows Server 2025 (AMD EPYC 7763, 4 logical CPUs, 16 GiB, no GPU), threads 1, 2, 4 | 5.35 probe passed: build id `2e68f567199245a4`; the states, node strategies and EV bits of the three probe specs are byte-identical to Linux at every thread count; every fault was refused cleanly; a killed 10M-deal run stopped in 2.0 s. The rollback step failed in the CI script itself (Git Bash `sha256sum` on a Windows path), not in the solver |
| [48902365581](https://github.com/derekwtgm/PTO/actions/runs/48902365581) | probe again, plus the 5.1 rollback `native/mwcli.exe` | passed: 5.1 (`b3e675bf…2f72`, build `7d08acc7eb4577ee`) is byte-identical to Linux too and refuses the same faults |
| [48904204515](https://github.com/derekwtgm/PTO/actions/runs/48904204515) | `tests/solver-identity-0370m64.test.cjs`, `tests/mwcli-bridge-0370m64.test.cjs` with the bundled `node.exe` and `mwcli.exe`, plus the two older tests with justified expectation changes | 37 passed, 0 failed, 0 skipped. Bridge medians on the runner: build id 15.8 ms, 100k AKQ deals 71.6 ms (peak 4.6 MiB), node 16.1 ms, exact EV 16.5 ms; identity check (SHA-256 + build id) 32 ms. Timeout (SIGTERM ignored), cancellation and the 10M-deal stop leave no process, state or work folder |

Development of the recorded-hand, replay, translation, chart, analyzer, service, UI, coverage and performance modules continues.
