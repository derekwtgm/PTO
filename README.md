# EightMax Workbench 0.37.0 • Milestone 6.9

[Windows report](BUILD-0.37.0-M6.9.md) · [PC guide](m69/GUIDE.txt) · [Interface](m69/INTEGRATION.md) · [Example exchange](INTEGRATION-EXAMPLE-6.9.json) · [Workflow](.github/workflows/m69.yml) · [Solver 5.39](https://github.com/derekwtgm/PTO/tree/eightmax-5.39)

Extract the Windows x64 ZIP and run `START-DESKTOP.cmd`. In Table control choose Tournament, Independent hands or Local screen test and press Start. The local reference target controls all eight simulated seats. No third-party client is enabled. The interface for a future private environment is documented and tested against the reference application only.

[Windows tests](https://github.com/derekwtgm/PTO/actions/runs/50141068222) recorded 4,967 target confirmations for 4,967 sends across the normal runs. See [verified counts](VALIDATION-0.37.0-M6.9.json) and [package checksums](EightMax-M69-SHA256.txt). Fault injection and scripted endurance tests are reported separately.

The [6.9 source overlay](m69) builds on the archived 6.8 package and pins 5.39 for live decisions. Offline study keeps 5.38 as its default. The solver uses a one-round response model with optional single-table ICM. The previous release notes below are historical.

---

# EightMax Workbench 0.37.0 • Milestone 6.8

[Windows build and execution report](BUILD-0.37.0-M6.8.md) · [PC instructions](m68/GUIDE.txt) · [Windows workflow](.github/workflows/m68.yml)

Extract the entire Windows x64 package and run `START-DESKTOP.cmd`. In Table control choose Tournament, Independent hands or Local screen test, set the table count and press Start. The live session uses the pinned 5.38 native solver. The local screen test launches a separate play-chip fixture with a single authorized seat. No third-party client is enabled or verified.

This branch builds from the archived 6.6 ZIP, the 6.7 assembly and the [6.8 source changes](m68). The experimental decision model has one opening size and no re-raises. Use the report for target confirmations, limits and separate fault tests. The older text below is retained as historical documentation.

---

# EightMax Test Workbench 0.37.0 - Milestone 6.6 (EightMax 5.37 as the default engine)

Branch `workbench-0370-milestone-6.6`, built on `workbench-0370-milestone-6.5`. Not merged into `main`.

- The Workbench analyses recorded simulator hands **offline**. Milestone 6.6 bundles **EightMax 5.37** (build `7f6da16c6019e6a4`,
  Solver API 1.2.0, `solvers/eightmax-5.37/mwcli.exe`, SHA-256 `15082670bc3ca20870bc347dfdda3f2222a06a97040b5b1f5ad2b901fc2c8f96`) as the
  default engine. 5.36 (supported), 5.35 (legacy) and the 5.1 rollback stay installed and selectable with `ENGINES.cmd`.
- Nothing the solver returns is sent to a table. Decision execution stays disabled. The desktop programs, `node.exe` (Node.js v22.23.5)
  and the 5.1 `mwcli.exe` are byte-identical to Milestone 6.5 (`BUILD-IDENTITY-0.37.0-Milestone-6.6.json`).
- No percentage of GTO accuracy is claimed. Every analysis result carries `gtoClaim: false` and `accuracyVerified: false`. Every
  availability and quality development target of the milestone was missed on the 134 cells and on the unseen set (Development Report).

**Status: published, NOT fully accepted.** Release CI round r7 ([49964783825](https://github.com/derekwtgm/PTO/actions/runs/49964783825),
Workbench dev commit `1cd9a8e`) is **PASS** (PASS 8): the 6.6 ZIP and the combined package each built twice byte-identical and verified,
the clean-folder full suite on a hosted Windows runner (2158 tests, 1973 pass, 0 fail, 185 skipped; skipped tests are not passes) and the
five-cell compatibility matrix (WB 6.5 + 5.36, WB 6.6 + 5.36, WB 6.6 + 5.37, WB 6.6 + 5.35 legacy, WB 6.6 + 5.1 rollback). The rounds
before it stay on record: r1 FAIL, r2 FAIL, r3 CANCELLED, r4 FAIL, r5 CANCELLED, r6 PASS on a superseded tree
(`dev-records-0.37.0-M6.6/release-ci-r1/` to `release-ci-r7/`). A release CI PASS is not full acceptance. EightMax 5.37 itself is released
but not fully accepted (c1d520 OPEN on Windows). Endurance round e5 on the published tree (run
[49964783859](https://github.com/derekwtgm/PTO/actions/runs/49964783859), dev commit `1cd9a8e`) is PASS 3, FAIL 0, BLOCKED 1: Linux 1 h
PASS (1389 jobs), Windows 1 h PASS (1064 jobs), Windows 4 h PASS (4959 jobs), each with 0 unexpected and 0 skipped jobs and every rule
judged and passed; the 8-hour profile is BLOCKED on hosted runners and NOT RUN on the PC. The earlier rounds stay on record, including
round e4's Windows 1 h and 4 h FAILs (a strategy-store defect, fixed in the published build; e4's one `run-store-failed` job did not
recur in e5, and its cause remains likely, not proven) ([Endurance Report](EightMax-0.37.0-Milestone-6.6-Endurance-Report.md)). Your PC
tests are NOT RUN.

Outstanding (none of these is a pass):

- 8-hour endurance: BLOCKED on CI (hosted jobs stop at 6 h); a PC test, NOT RUN
  ([Endurance Report](EightMax-0.37.0-Milestone-6.6-Endurance-Report.md) section 8);
- GPU checks (CUDA, OpenCL) on the RTX 4060 Ti: NOT RUN (no GPU result exists for 5.37);
- the 1-to-24-thread sweep on the i7-13700F: NOT RUN; the thread defaults stay **provisional**;
- heads-up identity of the shipped Windows `mwcli.exe` against 5.36: NOT RUN;
- 4K UI check on the real 3840 x 2160 monitor of the PC: NOT RUN;
- c1d520 in EightMax 5.37 (the automatic AVX2+FMA heads-up core on Windows): FAIL, OPEN; the bound is not widened;
- the trained run of the 2,776-situation matrix (about 185 machine hours): NOT RUN;
- 14 heads-up cells whose estimate is above 8192 MiB: NOT RUN.

## Download (Milestone 6.6)

| File | Contents |
|---|---|
| [`EightMax-Test-Workbench-0.37.0-Milestone-6.6.zip`](https://github.com/derekwtgm/PTO/raw/workbench-0370-milestone-6.6/EightMax-Test-Workbench-0.37.0-Milestone-6.6.zip) | The complete standalone Windows package with the bundled Node.js and the engines 5.37 (default), 5.36, 5.35 and the 5.1 rollback. 95,675,811 bytes, 2,696 entries. SHA-256 `5f4a819873fc09b5c448fe3ff1c9128f3e2bba08a4006ab916e8b70233bd6fe9` ([`.sha256`](https://github.com/derekwtgm/PTO/raw/workbench-0370-milestone-6.6/EightMax-Test-Workbench-0.37.0-Milestone-6.6.zip.sha256)) |
| [`EightMax-Test-Workbench-0.37.0-Milestone-6.6-evidence-beside.zip`](https://github.com/derekwtgm/PTO/raw/workbench-0370-milestone-6.6/EightMax-Test-Workbench-0.37.0-Milestone-6.6-evidence-beside.zip) | Optional: development evidence that no program needs (extract into its own folder, never into the Workbench folder). 13,240,511 bytes. SHA-256 `6185343f55134dec98ef946fb4f1fc7a4bbdcfa3c0472ecdb56ac3e23d596d8b` |
| [`EightMax-Workbench-0.37.0-M6.6-with-EightMax-5.37.zip`](https://github.com/derekwtgm/PTO/raw/workbench-0370-milestone-6.6/EightMax-Workbench-0.37.0-M6.6-with-EightMax-5.37.zip) | Optional combined package: the same Workbench files as the 6.6 ZIP plus five 5.37 documents (not the 5.37 programs). 95,745,180 bytes. SHA-256 `abfc6716a61353207241de1ebd80a4ae198ff880f5032f9abed9653bd1b4471c` ([`.sha256`](https://github.com/derekwtgm/PTO/raw/workbench-0370-milestone-6.6/EightMax-Workbench-0.37.0-M6.6-with-EightMax-5.37.zip.sha256), [`.identity.json`](https://github.com/derekwtgm/PTO/raw/workbench-0370-milestone-6.6/EightMax-Workbench-0.37.0-M6.6-with-EightMax-5.37.identity.json)) |
| [`EightMax-Windows-5.37.zip`](https://github.com/derekwtgm/PTO/raw/eightmax-5.37/release-5.37/EightMax-Windows-5.37.zip) | The EightMax 5.37 release (branch `eightmax-5.37`, `release-5.37/`), with the thread and GPU check for the PC. 103,575,837 bytes. SHA-256 `99363813d434a2aa373ced99b5d188de09aa0892a30e7ffc6d5c15e9ffd44f01` ([`.sha256`](https://github.com/derekwtgm/PTO/raw/eightmax-5.37/release-5.37/EightMax-Windows-5.37.sha256)); beside archive [`EightMax-5.37-evidence-beside.zip`](https://github.com/derekwtgm/PTO/raw/eightmax-5.37/release-5.37/EightMax-5.37-evidence-beside.zip) `35e326268d42b36d88c42242a6e242d482768b5f2067ac64ab484f9ea51cbd5b` |
| [`DELIVERABLES-0.37.0-Milestone-6.6.sha256`](https://github.com/derekwtgm/PTO/raw/workbench-0370-milestone-6.6/DELIVERABLES-0.37.0-Milestone-6.6.sha256) | The SHA-256 of every 6.6 deliverable, of the 5.37 release files and of the programs inside the 6.6 ZIP |
| [`EightMax-0.37.0-Milestone-6.6-PC-Test-Instructions.md`](EightMax-0.37.0-Milestone-6.6-PC-Test-Instructions.md) | What to run on your PC, in order, with the expected results |
| [`RUN-0370-MILESTONE6.6-TESTS.cmd`](m370m66-overlay/EightMax-Test-Workbench/RUN-0370-MILESTONE6.6-TESTS.cmd), [`READ-ME-MILESTONE-0.37.0-M6.6-TESTS.txt`](m370m66-overlay/EightMax-Test-Workbench/READ-ME-MILESTONE-0.37.0-M6.6-TESTS.txt), [`RUN-ENDURANCE-0370M66.cmd`](m370m66-overlay/EightMax-Test-Workbench/RUN-ENDURANCE-0370M66.cmd), [`ENGINES.cmd`](m370m66-overlay/EightMax-Test-Workbench/ENGINES.cmd) | The test launcher and its instructions, the 8-hour endurance launcher and the engine manager (all also inside the ZIP) |

## Reports (Milestone 6.6)

| Report | Contents |
|---|---|
| [`EightMax-0.37.0-Milestone-6.6-Development-Report.md`](EightMax-0.37.0-Milestone-6.6-Development-Report.md) | Scope, deliverables, every round in order (release CI r1 to r7, endurance), defects and fixes, test totals, what is outstanding |
| [`EightMax-0.37.0-Milestone-6.6-API-and-Compatibility.md`](EightMax-0.37.0-Milestone-6.6-API-and-Compatibility.md) | Solver API 1.2.0, `resultCompatibleWith` and its evidence, the engine manager, the CI combination matrix |
| [`EightMax-0.37.0-Milestone-6.6-Coverage-Before-After.md`](EightMax-0.37.0-Milestone-6.6-Coverage-Before-After.md) | B0 (6.5 with 5.36) against B1 (6.6 with 5.37): the 134 cells, the 62-decision study, the unseen set, the 2,776-situation matrix |
| [`EightMax-0.37.0-Milestone-6.6-Mathematical-Report.md`](EightMax-0.37.0-Milestone-6.6-Mathematical-Report.md) | Training, EV estimation, `averageThenCurrent`, fallback, stability measures, heads-up DCFR storage, reference games, the c1d520 analysis |
| [`EightMax-0.37.0-Milestone-6.6-Endurance-Report.md`](EightMax-0.37.0-Milestone-6.6-Endurance-Report.md) | Endurance purpose and rules, the 22-job cycle, rounds e1 to e5 (e5 on the published tree: Linux 1 h, Windows 1 h and 4 h PASS; 8 h BLOCKED, a PC test), what e5 settles from e4, acceptance |
| [`EightMax-0.37.0-Milestone-6.6-CPU-GPU-Memory-Report.md`](EightMax-0.37.0-Milestone-6.6-CPU-GPU-Memory-Report.md) | Threads, memory, GPU; the open PC items |
| [`EightMax-0.37.0-Milestone-6.6-Investigation-Unsuccessful-Decisions-and-Regressions.md`](EightMax-0.37.0-Milestone-6.6-Investigation-Unsuccessful-Decisions-and-Regressions.md) | Unsuccessful decisions and their classes, the 18 Windows regression failures of 5.36, the 6.6 P1 defects, what remains open |
| [`BUILD-IDENTITY-0.37.0-Milestone-6.6.json`](BUILD-IDENTITY-0.37.0-Milestone-6.6.json) | Build identity of the 6.6 ZIP (dev commit `1cd9a8e`, engines, executables) |
| [`dev-records-0.37.0-M6.6/`](dev-records-0.37.0-M6.6/) | Design, reconnaissance, every CI, benchmark and endurance round record |
| [`m370m66-overlay/EightMax-Test-Workbench/`](m370m66-overlay/EightMax-Test-Workbench/) | Every file that Milestone 6.6 adds to or changes in the Milestone 6.5 ZIP |
| [`.github/workflows/windows-0370-m66.yml`](.github/workflows/windows-0370-m66.yml), [`ci-request-0370m66.json`](ci-request-0370m66.json), [`.github/workflows/m66-endurance.yml`](.github/workflows/m66-endurance.yml), [`m66-endurance-request.json`](m66-endurance-request.json) | Release CI (round r7) and endurance (round e5) of the committed tree. Results are on the branches `m66-0370-results/<run id>-*` |

The Milestone 6.4 landing text follows unchanged.

---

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
