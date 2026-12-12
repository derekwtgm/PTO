# EightMax Test Workbench 0.37.0 Milestone 6.4: validation report

@@STATUS@@

Solver accuracy and integration accuracy are reported separately (mathematical validation summary). **No GTO accuracy is claimed.**
A check that did not run is reported NOT RUN or SKIPPED and is never counted as passed. No acceptance threshold was changed.

## 1. Release

| | |
|---|---|
| ZIP | `EightMax-Test-Workbench-0.37.0-Milestone-6.4.zip`, 87,087,728 bytes, 1,882 entries (1,881 listed in `SHA256SUMS.txt`, plus that file); every entry dated 2026-12-11 12:00 |
| SHA-256 | `d3b5371767997805fc734da1d399e7bcc8d225403345bf12969de2a52895ceac` (release candidate 2) |
| Replaced | release candidate 1, `59d3c0d9456a1b36cc31c3108a259f55031bff609ba840430d15ff00e59d6008`: its release run found three defects in the test tools (section 3). Candidate 2 differs only in those tools, their tests and `SHA256SUMS.txt`; no application, simulator, input, capture or host file changed |
| Reproducible | packaged twice from the same tree: the same SHA-256 both times. `tools/make-release-0370m64.py verify` on a fresh extraction into a folder whose path contains spaces: ok (`ZIP-VERIFICATION-0.37.0-Milestone-6.4.json`) |
| Branch | `workbench-0370-milestone-6.4`, created from `workbench-0370-milestone-6.3` (`bd58a3bd`) |
| Source | `m370m64-overlay/`: every file that is new or differs from the Milestone 6.3 ZIP; the CI workflows build the 6.4 tree from the 6.3 ZIP and this overlay |
| Previous milestone | Milestone 6.3 ZIP `9c2d8243...acf5`, final run [48689053177](https://github.com/derekwtgm/PTO/actions/runs/48689053177) |
| Version | application 0.37.0 (`src/engine.js` unchanged); no executable rebuilt: the 7 Workbench executables, `node.exe` and the EightMax 5.1 engine are byte-identical to Milestone 6.3 |
| New program | `solvers/eightmax-5.35/mwcli.exe`, SHA-256 `621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841`, 4,821,504 bytes, build `2e68f567199245a4`: the unchanged program of the EightMax 5.35 release archive (`62a8789a...5a21`). It is the only new program, used only by the offline solver analysis |
| Rollback | `native/mwcli.exe` (EightMax 5.1, `b3e675bf...2f72`, build `7d08acc7eb4577ee`), byte-identical, still used by the 5.1 paths and tests |

## 2. CI runs

All Windows results come from GitHub-hosted `windows-latest` machines (Windows Server 2025, 4 logical processors, 16 GiB, no GPU; the
CPU model varies by run). Linux results come from `ubuntu-latest` and from the Linux development container.

| Round | Run | Commit | What | Result |
|---|---|---|---|---|
| 1 | [48902124622](https://github.com/derekwtgm/PTO/actions/runs/48902124622) | `5bc2fa07` | probe: bundled `mwcli.exe` 5.35 at 1, 2 and 4 threads, faults, the 5.1 rollback | 5.35 probe passed (states, node strategies and EV bits identical to Linux at every thread count). The run failed in its rollback step: the CI script's `sha256sum` could not read a Windows path |
| 2 | [48902365581](https://github.com/derekwtgm/PTO/actions/runs/48902365581) | `ba05842e` | probe again with the hash read from stdin | passed; 5.1 identical to Linux too |
| 3 | [48904204515](https://github.com/derekwtgm/PTO/actions/runs/48904204515) | `a39d78fc` | solver identity and process bridge tests on Windows | 37 passed, 0 failed, 0 skipped |
| 4 | [48905119396](https://github.com/derekwtgm/PTO/actions/runs/48905119396) | `30bb87c8` | recorded hands, replay, recorder | 61 passed, 0 failed, 0 skipped |
| 5 | [48912751744](https://github.com/derekwtgm/PTO/actions/runs/48912751744) | `60afe589` | translator, validator, chart source; 15 engine node checks with `mwcli.exe` | 50 passed, 0 failed; 15 of 15 node checks |
| 6 | [48919754689](https://github.com/derekwtgm/PTO/actions/runs/48919754689) | `c92822d7` | first integration on Windows, standalone check, launchers, analyzer, service, result tests | first integration PASS; **39 passed, 1 failed**, 4 skipped; the standalone check **exited 1** on the CRLF line end. GitHub shows this run as successful: the workflow judged its UTF-16 summary file with `grep` and missed both. Repaired (the judge decodes the file; rounds 3-5 were re-checked from their TAP files) |
| 7 | [48934878880](https://github.com/derekwtgm/PTO/actions/runs/48934878880) | `35dad6d1` | release-candidate overlay: 18 Milestone 6.4 test files and the 6.3/4.0 release and isolation tests on Linux and Windows; 9 tool commands on Windows, including the performance and fault tools and a 10-cell native coverage subset | Linux 230 passed, **1 failed**, 3 skipped; Windows 222 passed, **1 failed**, 11 skipped; every command OK. Both failures repaired (section 3) |
| 8 | [48936809278](https://github.com/derekwtgm/PTO/actions/runs/48936809278) | `3bab963b` | the same, plus `verify-result --recompute` of the committed Linux result on Windows | Linux 231 passed, 0 failed, 3 skipped; Windows 223 passed, 0 failed, 11 skipped; all 9 commands OK |
| release run 1 | [48938363920](https://github.com/derekwtgm/PTO/actions/runs/48938363920) | `12971171` | release candidate 1 (`59d3c0d9...`): the complete release matrix | **failed**: option A (startup isolation check), options N and W and `full (m64)` (the 39 fault cases; `full (m64)` otherwise 1,606 passed), and all 22 Milestone 6.4 sustained jobs (could not start their harness). Passed: plan, package, probe, dialog, startup, profile, options J, L and U, and the 2 Milestone 6.3 baseline sustained jobs. Cancelled once the repairs were ready, with 12 jobs still running (`full (m63)`, options H and I at both scales, K, M, P, R, S, V, and the Linux suite); they run again in release run 2 |
| Defender 1 | [48938363915](https://github.com/derekwtgm/PTO/actions/runs/48938363915) | `12971171` | Microsoft Defender scan of candidate 1 and the 6.3 ZIP | no threats (section 7) |
| release run 2 | @@FINALRUNLINK@@ | @@FINALCOMMIT@@ | release candidate 2 (`d3b53717...`): @@FINALWHAT@@ | @@FINALRESULT@@ |
| Defender 2 | @@DEFRUNLINK@@ | @@FINALCOMMIT@@ | Microsoft Defender scan of candidate 2 and the 6.3 ZIP | @@DEFRESULT@@ |

Skips in rounds 7 and 8 (they are not passes): on both systems 3 browser tests need Playwright, which is not on the development CI
runners (they passed on Linux dev, section 4). On Windows also: 5 tests need the Linux `mwcli` (their Windows counterparts ran as tool
commands with `mwcli.exe`), 1 reads `/proc`, 1 checks POSIX permissions, 1 runs only off Windows.

## 3. Failures found by the runs and their repairs

| Found in | Failure | Cause | Repair | Confirmed |
|---|---|---|---|---|
| round 6, Windows | standalone check exit 1 | `mwcli.exe` ends its output line with CRLF; the check compared bytes with the Linux (LF) output | the check accepts the LF or the CRLF hash and says which ("identical apart from the line ending") | round 7: RESULT OK |
| round 6, Windows | analyzer test "no solver" | the bundled solver is present on Windows | the test uses an empty `--solver-folder` | round 7 |
| round 6 | the run was shown as successful | the workflow read its UTF-16 summary with `grep` | the judge decodes UTF-16 and honours an expected exit code per command | rounds 7 and 8 failed and passed correctly |
| round 7, Linux runner | first integration: committed expectations not all reproduced | one Holm-adjusted p-value in mwcli's EV output printed `0.006107846109778493` against the committed `...494`; every EV bit, the state and the node output were identical. mwcli computes these statistics with the C library's `erfc`, `pow`, `log`, `sin`, `cos`, which can round the last place differently | in `hands[].multipleComparisons` and `hands[].bounded` only, a number may differ by at most 1e-12 relative, and each such value is listed; every other value must still be identical | round 8: PASS on the Linux runner, "1 inference statistic(s) differ in the last places, listed" |
| round 7, Windows | analyzer command-line test: `identity` expected exit 1 | the bundled `mwcli.exe` verified (exit 0) | `identity --solver-folder`; the test checks the bundled solver on Windows and its absence elsewhere | round 8 |
| review of round 7 | (latent) `verify-result --recompute` of a Linux result on Windows would fail | the recompute compared the raw node-output hash | results also store `nodeOutputSha256Lf`; the recompute compares it | round 8: VERIFIED on Windows, "identical apart from the line ends" |
| round 7 output | the Windows performance report said "Not measured here: the Windows mwcli.exe" and the fault table showed "0" processes left where processes cannot be checked | static text in `tools/solver-perf-0370m64.cjs` | the text depends on the program kind; "not checked" where `/proc` is missing | @@PERFFIX@@ |
| release run 1, option A | `FAIL analysis isolated from gameplay: ... src/full-hand.js -> service; ... desktop/CaptureService.cs -> service` (15 Milestone 6.3 files) | the check in `tools/m64-0370-tests.cjs` looked for the bare module name `service` (of `analysis/service.cjs`) anywhere in the text, so `solver-service.js` and `CaptureService` matched. `tests/isolation-0370m64.test.cjs` already used the right rule; the development runs never started option A | the check uses the marks of the isolation test: browser modules by name, Node-only modules with their folder (`analysis/service`), the published UMD globals, whole words only. `tests/runner-0370m64.test.cjs` runs the check and tests the pattern on references it must and must not report | @@FIX-A@@ |
| release run 1, sustained jobs | `TypeError: Cannot read properties of undefined (reading 'join')`, `harness Node flags not found` | the release workflow reads `HARNESS_NODE_FLAGS` from `tools/m64-0370-tests.cjs`, which did not export it (the 6.3 runner does) | the 6.4 runner exports the 6.3 flags it already uses (`--min-semi-space-size=16 --max-semi-space-size=16`); a test runs the workflow's exact command | @@FIX-S@@ |
| release run 1, options N and W | 39 of 39 fault cases: `no work artefact in the application folder`, listing the 8 example states of Milestone 6.3 (`examples/engine-fixtures/**/*.state`) | a case reported every `.state` file of the application folder dated after the case started. The release ZIP dated its entries 2026-12-12 09:00, later than the run (05:52 UTC), so the extracted release's own files looked new. The development runs used a checkout, whose files are older | a case compares the folder with a list taken before it (path, time, size), whatever the clock; the ZIP stamp is 2026-12-11 12:00 and the packaging refuses a stamp that is not yet past in every time zone. A test with shipped files dated 6 hours ahead | @@FIX-N@@ |
| local check of candidate 2 | `hidePaths` named an application folder inside the temporary folder `<temp>/...` instead of `<app>` (an assertion of the fault test failed when the extracted ZIP was under `/tmp`) | the temporary folder was replaced before the application folder | the longest path is replaced first; tested | local, section 4 |

## 4. Local runs (Linux development container)

| Run | Result |
|---|---|
| Candidate 1: Milestone 6.4 and release tests with the real Linux `mwcli` 5.35 and Playwright (`m370m64-evidence/final-linux-dev/`) | 234 tests, **234 passed**, 0 failed, 0 skipped (96 s) |
| Candidate 2, in the development tree, after the release-run-1 repairs (`final-linux-dev/...-rc2.tap`) | 237 tests (the 234 plus 3 new), **237 passed**, 0 failed, 0 skipped (67 s) |
| Candidate 2, in the ZIP extracted to a folder under `/tmp` whose path holds spaces and `é`, with the 8 shipped example states dated 6 hours ahead (the release-run-1 conditions; `m370m64-evidence/release-candidate-2/`) | startup checks (option A): PASS. Tests: 234 passed, **3 failed**: the 3 browser tests, because this container runs with the C locale, in which Chromium cannot open a file whose path holds `é` (shown by moving the page and the file separately: only the file path matters). With a UTF-8 locale the 4 browser tests passed. Windows paths are Unicode and the GitHub Linux runners use C.UTF-8. (The first package of candidate 2 also showed the `hidePaths` defect of section 3; repaired and repackaged.) |
| Milestone 6.3 suite (182 files) on the 6.3 tree and on the 6.4 tree (`m370m64-evidence/regression/`) | 1,500 tests each: 1,382 passed, 0 failed, 118 skipped; identical by name and outcome. The 118 skips need Windows programs, Mono, .NET, PowerShell or the 5.1 engine and are NOT counted as passed |
| Expanded validation matrix (P4), 1034 cells, 134 native | strategy coverage report |
| Performance and fault tools (P6) | performance report |
| Independent reproduction of the first integration decision | integration report, section 7 |

## 5. Verification of the reports

Every number and factual statement of the seven 6.4 reports was checked against the evidence files and the code by three
independent checkers and a completeness critic: 466 statements, 77 problems raised (some twice). All were corrected or given a source
before publication (development log, checkpoint 5). The largest corrections: the engine accepts postflop roots (only the Workbench
translator does not build them); postflop analysis is stated plainly as not available at the budgets used; the cause of the spec byte
difference (number formatting); the count of cells without an exact chart (762); the adversarial review record (46 items).

## 6. Results of the final run

@@FINALDETAIL@@

## 7. Defender

Run [48938363915](https://github.com/derekwtgm/PTO/actions/runs/48938363915) scanned release candidate 1 (`59d3c0d9...`) and the
Milestone 6.3 ZIP on a GitHub-hosted Windows Server 2025 machine with Defender platform 4.18.26100.4; after a
signature update from Microsoft (MMPC, 37 s) the engine was 1.1.26110.6 and the signatures 1.465.53.0 (12/11/2026 18:53). Samples were never sent (SubmitSamplesConsent 2). Evidence: `m370m64-evidence/defender-rc1/`.

| Pass | Defender settings | 6.4 ZIP | 6.3 ZIP | 6.4 extracted | 6.3 extracted |
|---|---|---|---|---|---|
| A | local only (MAPSReporting 0) | exit 0, no threats | exit 0, no threats | exit 0, no threats | exit 0, no threats |
| B | cloud lookup (MAPSReporting 2), samples never sent | exit 0, no threats | exit 0, no threats | exit 0, no threats | exit 0, no threats |
| C | real-time and download protection requested on, cloud lookup | download save HRESULT 0x00000000, file kept after write and after save | the same | | |

Defender detections recorded on the runner: 0. The 6.4 tree contains `solvers\eightmax-5.35\mwcli.exe` (4,821,504 bytes, not
signed, SHA-256 `621f81b1...a841`); it was scanned in passes A and B with the rest of the tree. A scan on a GitHub machine does not
show what Defender on your PC, with your settings and cloud verdicts, will do: that remains a PC test.

@@DEFDETAIL2@@

## 8. Open, NOT RUN, and needing your PC

- **Your PC: NOT RUN.** EightMax 5.35 has never run on your PC. The runs are in `EightMax-0.37.0-Milestone-6.4-PC-Test-Instructions.md`:
  options A, N, W, U, the standalone check, the Solver Analysis section at 3840 x 2160 and 125 %, `--cuda-info` / `--opencl-info`,
  Defender and SmartScreen with your settings, and optionally V.
- **GPU: NOT RUN.** No CI machine has a GPU. The analysis trains on the CPU.
- **Postflop native results: not available** at the budgets used (0 of 41 turn and river cells, 6 of 22 flop cells gave a strategy).
- **Multiway solver accuracy: not measured.** The solver gives no exploitability figure for more than 2 seats; the first-integration
  result is a budget-dependent sample (mathematical validation summary).
- **Memory growth over hours: NOT RUN.** The service measurements last about one minute.
- **Leftover processes on Windows: not checked** (no `/proc`); work folders and files were checked.
@@OPENEXTRA@@
