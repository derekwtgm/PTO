# EightMax Test Workbench 0.37.0 - Milestone 6.4 (native solver integration and decision validation)

Branch `workbench-0370-milestone-6.4`, created from `workbench-0370-milestone-6.3`. Not merged into `main`.

- The Workbench analyses recorded simulator hands **offline**. It replays a hand, reconstructs each decision with its own rules
  engine, and passes it to the bundled **EightMax 5.35** solver (build `2e68f567199245a4`, `solvers/eightmax-5.35/mwcli.exe`,
  SHA-256 `621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841`) or looks it up in the solver's pinned charts.
- Nothing the solver returns is sent to a table. Decision execution stays disabled. Every executable of Milestone 6.3 (the 5 desktop
  programs, `node.exe` and the 5.1 `mwcli.exe`) and every gameplay, input, capture, simulator and desktop host source file is
  byte-identical to Milestone 6.3. The only new program is `solvers/eightmax-5.35/mwcli.exe`; `dashboard.html`, `START.html` and
  `tools/build.py` change only to load the Solver Analysis section. The emergency stop and the simulator isolation are unchanged.
- Rollback: the EightMax 5.1 program `native/mwcli.exe` (SHA-256 `b3e675bf...2f72`) is unchanged in the package.
- No percentage of GTO accuracy is claimed. Every analysis result carries `gtoClaim: false` and `accuracyVerified: false`.

**Status: released** (candidate 4, `adb50299...`). Every job of the Windows and Linux release matrix passed in runs on this ZIP (three of them, `full (m63)`, `b63-t8-1x10` and `b63-c6-1x10`, test the 6.3 ZIP as the baseline, and the Linux and profile jobs also test the 6.3 ZIP beside this one): release run 5 ([48947273685](https://github.com/derekwtgm/PTO/actions/runs/48947273685), the complete matrix: 47 of 49 jobs), release run 6 ([48948196673](https://github.com/derekwtgm/PTO/actions/runs/48948196673): the options that start the solver, after a repair of the CI workflow's engine-process watch) and release run 7 ([48950255585](https://github.com/derekwtgm/PTO/actions/runs/48950255585): 3840 x 2160 at 125 %). The two jobs that failed in run 5 failed in the CI workflow, not in the package (validation report, sections 3 and 6). Defender ([48947273682](https://github.com/derekwtgm/PTO/actions/runs/48947273682)) found no threats, with every exclusion of the runner image removed. Your PC tests are NOT RUN.

## Download

| File | Contents |
|---|---|
| [`EightMax-Test-Workbench-0.37.0-Milestone-6.4.zip`](https://github.com/derekwtgm/PTO/raw/workbench-0370-milestone-6.4/EightMax-Test-Workbench-0.37.0-Milestone-6.4.zip) | The complete standalone Windows package: source, tests, bundled Node.js 22.23.5, the EightMax 5.35 solver and charts, and the 5.1 rollback. 87,090,429 bytes, 1,882 entries. SHA-256 `adb50299cfc19cf6a51db3b472bff413de1e2fd3e53883e051844b52ee4b2fe2` ([`.sha256`](https://github.com/derekwtgm/PTO/raw/workbench-0370-milestone-6.4/EightMax-Test-Workbench-0.37.0-Milestone-6.4.zip.sha256)) |
| [`EightMax-0.37.0-Milestone-6.4-PC-Test-Instructions.md`](EightMax-0.37.0-Milestone-6.4-PC-Test-Instructions.md) | What to run on your PC, in order, with the expected results |
| [`RUN-0370-MILESTONE6.4-TESTS.cmd`](m370m64-overlay/EightMax-Test-Workbench/RUN-0370-MILESTONE6.4-TESTS.cmd), [`READ-ME-MILESTONE-0.37.0-M6.4-TESTS.txt`](m370m64-overlay/EightMax-Test-Workbench/READ-ME-MILESTONE-0.37.0-M6.4-TESTS.txt) | The test launcher and its instructions (both are also inside the ZIP). New choices: N solver analysis, U expanded validation, W performance and faults |
| [`RUN-SOLVER-ANALYSIS.cmd`](m370m64-overlay/EightMax-Test-Workbench/RUN-SOLVER-ANALYSIS.cmd), [`STANDALONE-SOLVER-CHECK.cmd`](m370m64-overlay/EightMax-Test-Workbench/STANDALONE-SOLVER-CHECK.cmd) | The analysis command line and service, and the standalone solver check, which shares no Workbench code |
| [`examples/solver-analysis/`](m370m64-overlay/EightMax-Test-Workbench/examples/solver-analysis/) | Recorded hand examples (`hands/`), the first-integration results and comparison (`first-integration/`), the coverage and performance summaries |

## Reports

| Report | Contents |
|---|---|
| [`EightMax-0.37.0-Milestone-6.4-Native-Solver-Integration-Report.md`](EightMax-0.37.0-Milestone-6.4-Native-Solver-Integration-Report.md) | P2 and P3: what was built, the source labels, the limits, isolation from gameplay, the first integration test and its independent reproduction |
| [`EightMax-0.37.0-Milestone-6.4-Strategy-Coverage-Report.md`](EightMax-0.37.0-Milestone-6.4-Strategy-Coverage-Report.md) | P4: 1,034 recorded situations, each exact, approximate or unsupported; what the solver actually trained at the budgets used |
| [`EightMax-0.37.0-Milestone-6.4-Mathematical-Validation-Summary.md`](EightMax-0.37.0-Milestone-6.4-Mathematical-Validation-Summary.md) | The solver's accuracy (the AKQ toy game with exact exploitability, the convergence study of the first-integration spot, native against chart), kept separate from the integration's accuracy |
| [`EightMax-0.37.0-Milestone-6.4-Performance-Report.md`](EightMax-0.37.0-Milestone-6.4-Performance-Report.md) | P6: timings, CPU, memory, the fault cases, the hardware requirements |
| [`EightMax-0.37.0-Milestone-6.4-Solver-Assessment.md`](EightMax-0.37.0-Milestone-6.4-Solver-Assessment.md) | P1: the solver version, commit, SHA-256, compatibility, and supported and missing capabilities |
| [`EightMax-0.37.0-Milestone-6.4-Validation.md`](EightMax-0.37.0-Milestone-6.4-Validation.md) | Build identity, every CI run, the failures found and their repairs, the local runs, Defender, and what is open |
| [`EightMax-0.37.0-Milestone-6.4-Development-Log.md`](EightMax-0.37.0-Milestone-6.4-Development-Log.md) | The checkpoints of the work |
| [`BUILD-IDENTITY-0.37.0-Milestone-6.4.json`](BUILD-IDENTITY-0.37.0-Milestone-6.4.json), [`ZIP-VERIFICATION-0.37.0-Milestone-6.4.json`](ZIP-VERIFICATION-0.37.0-Milestone-6.4.json), [`DELIVERABLES-0.37.0-Milestone-6.4.sha256`](DELIVERABLES-0.37.0-Milestone-6.4.sha256) | Build identity, a strict check of a fresh extraction, and the SHA-256 of every deliverable |
| [`m370m64-evidence/`](m370m64-evidence/README.md) | Evidence behind the reports (not part of the package) |
| [`m370m64-overlay/EightMax-Test-Workbench/`](m370m64-overlay/EightMax-Test-Workbench/) | Every file that Milestone 6.4 adds to or changes in the Milestone 6.3 ZIP, byte-identical to the ZIP |
| [`.github/workflows/windows-0370-m64.yml`](.github/workflows/windows-0370-m64.yml), [`ci-request-0370m64.json`](ci-request-0370m64.json), [`.github/workflows/windows-0370-m64-defender.yml`](.github/workflows/windows-0370-m64-defender.yml), [`defender-request-0370m64.json`](defender-request-0370m64.json) | Windows CI of the committed ZIP and its Defender scan. Results are on the branches `m64-0370-results/<run id>-*` |

## The first integration test (P3)

Hand recorded on the simulator table: NLHE, 8-handed tournament, 25 BB stacks, SB 0.5, BB 1, individual ante 0.1 BB, so the opening
pot is 2.3 BB. UTG to HJ fold, CO raises to 2.5 BB, BTN and SB fold. The hero is in the BB with 5d5h.

All 19 facts written down by hand before the run were reconstructed identically: 14 by the Workbench's replay, 5 by the engine through
the independent Python spec and the standalone solver. The same scenario was also run through the solver on its
own, from a spec written by an independent Python program. The two paths agree on the trained state, the decision node, the actions,
the bet sizes, and the bits of every frequency and EV (23 of 23 comparisons identical). A third, separate reproduction and the Windows
CI agree too.

The solver's answer at 500,000 deals is a sample of its model at that budget, not a recommendation:

| Action | Frequency | EV (BB) |
|---|---|---|
| fold | 0.36 % | -1.10 |
| call 2.5 | 4.23 % | 0.573 |
| raise to 7.5 | 60.13 % | 0.539 |
| all-in 24.9 | 35.28 % | 0.334 |

The most frequent action (raise) is not the best-EV action (call). That EV difference, 0.033 BB, is inside the combined standard error
of 0.171 BB (first-integration report). The Workbench warns that the call EV leans 46.6 % on fallback strategies (influence
substantial) and shows each EV with its standard error.

Earlier milestones: their reports, launchers, ZIPs and records stay on this branch under their own names (for example
`EightMax-0.37.0-Milestone-6.3-*`, `RUN-0370-MILESTONE6-TESTS.cmd`, `BUILD-IDENTITY-0.37.0-Milestone-6.3.json`, `m370m63-*`); their landing
text is in the history of `README.md`.
