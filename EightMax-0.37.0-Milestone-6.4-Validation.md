# EightMax Test Workbench 0.37.0 Milestone 6.4: validation report

@@STATUS@@

Solver accuracy and integration accuracy are reported separately (mathematical validation summary). **No GTO accuracy is claimed.**
A check that did not run is reported NOT RUN or SKIPPED and is never counted as passed. No acceptance threshold was changed.

## 1. Release

| | |
|---|---|
| ZIP | `EightMax-Test-Workbench-0.37.0-Milestone-6.4.zip`, 87,090,242 bytes, 1,882 entries (1,881 listed in `SHA256SUMS.txt`, plus that file); every entry dated 2026-12-11 12:00 |
| SHA-256 | `ca33235873cead3f863b8ad222825b07eac89936670eba32a6a028ce408ec28a` (release candidate 3) |
| Replaced | candidate 1 `59d3c0d9456a1b36cc31c3108a259f55031bff609ba840430d15ff00e59d6008` and candidate 2 `d3b5371767997805fc734da1d399e7bcc8d225403345bf12969de2a52895ceac`: their release runs and an independent review of the repairs found defects in the Milestone 6.4 test tools (section 3). Candidate 3 differs from candidate 1 in 7 entries only, `SHA256SUMS.txt` and 6 test tools and tests (`tools/m64-0370-tests.cjs`, `tools/solver-perf-0370m64.cjs`, `tools/make-release-0370m64.py`, `tests/isolation-0370m64.test.cjs`, `tests/runner-0370m64.test.cjs`, `tests/solver-faults-0370m64.test.cjs`), and in the entry date (2026-12-11 12:00 instead of 2026-12-12 09:00). No application, simulator, input, capture, host or solver file changed |
| Reproducible | packaged twice from the same tree: the same SHA-256 both times. `tools/make-release-0370m64.py verify` on a fresh extraction into a folder whose path contains spaces: ok (`ZIP-VERIFICATION-0.37.0-Milestone-6.4.json`) |
| Branch | `workbench-0370-milestone-6.4`, created from `workbench-0370-milestone-6.3` (`bd58a3bd`) |
| Source | `m370m64-overlay/`: every file that is new or differs from the Milestone 6.3 ZIP. The development workflow builds the 6.4 tree from the 6.3 ZIP and this overlay; the release workflow tests the committed ZIP |
| Previous milestone | Milestone 6.3 ZIP `9c2d8243...acf5`, final run [48689053177](https://github.com/derekwtgm/PTO/actions/runs/48689053177) |
| Version | application 0.37.0 (`src/engine.js` unchanged); no executable rebuilt: the 7 recorded executables (the 5 desktop programs in `desktop/bin/`, `runtime/node/node.exe` and the EightMax 5.1 engine `native/mwcli.exe`) are byte-identical to Milestone 6.3 |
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
| release run 1 | [48938363920](https://github.com/derekwtgm/PTO/actions/runs/48938363920) | `12971171` | candidate 1 (`59d3c0d9...`): the complete release matrix | **cancelled after failures** (GitHub: cancelled): 26 jobs failed, 11 passed, 12 cancelled. Failed: option A (its isolation check), options N and W and `full (m64)` (the 39 fault cases; `full (m64)` otherwise 1,606 passed), all 22 Milestone 6.4 sustained jobs (their harness could not start). Options A, N and W also tripped the workflow's engine-process watch (1, 4 and 3 entries without a path, section 3). Passed: plan, package, probe, dialog, startup, profile, options J, L and U, the 2 Milestone 6.3 baseline sustained jobs. Cancelled once the repairs were ready: `full (m63)`, options H and I at both scales, K, M, P, R, S, V, the Linux suite |
| Defender 1 | [48938363915](https://github.com/derekwtgm/PTO/actions/runs/48938363915) | `12971171` | Defender scan of candidate 1 and the 6.3 ZIP | no threats (section 7) |
| release run 2 | [48941101844](https://github.com/derekwtgm/PTO/actions/runs/48941101844) | `4ae0f2fa` | candidate 2 (`d3b53717...`): the complete release matrix | **cancelled** at 06:48 UTC for candidate 3 (GitHub: cancelled): 10 jobs passed, 2 failed, 37 cancelled. Passed: plan, package, dialog, startup, profile, probe, options A (with the candidate 2 isolation check), J, L and U. Options N and W failed on the engine-process watch alone (3 and 1 entries without a path, section 3); their tests passed: N 207 passed, 0 failed, 10 skipped, first integration identical; W the 39 fault cases ran, 0 failed. At the cancel, 7 Milestone 6.4 sustained jobs had run for 3 to 22 minutes and were inside their sustained step (in run 1 that step failed at once); a cancelled job has no result. Evidence: `m370m64-evidence/release-run-2/` |
| Defender 2 | [48941101832](https://github.com/derekwtgm/PTO/actions/runs/48941101832) | `4ae0f2fa` | Defender scan of candidate 2 and the 6.3 ZIP | no threats (section 7) |
| release run 3 | [48943737395](https://github.com/derekwtgm/PTO/actions/runs/48943737395) | `e96853b6` | candidate 3 (`ca332358...`): the complete release matrix | **cancelled** after option A failed (GitHub: cancelled): option A's tests passed on Windows (RESULT PASS; the isolation check on 386 files; build id `2e68f567199245a4`), but the job failed on the engine-process watch, which counted the bundled 5.35 program as "any other" because event 4688 names it by its NT device path (section 3). Passed before the cancel: plan, package, startup, profile; 44 jobs cancelled. Evidence: `m370m64-evidence/release-run-3/` |
| Defender 3 | [48943737390](https://github.com/derekwtgm/PTO/actions/runs/48943737390) | `e96853b6` | Defender scan of candidate 3 and the 6.3 ZIP | no threats (section 7) |
| release run 4 | @@FINALRUNLINK@@ | `3c2da661` | candidate 3 (`ca332358...`, the same ZIP): the complete release matrix with the repaired watch | @@FINALRESULT@@ |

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
| round 7 output | the Windows performance report said "Not measured here: the Windows mwcli.exe" and the fault table showed "0" processes left where processes cannot be checked | static text in `tools/solver-perf-0370m64.cjs` | the text depends on the program kind; "not checked" where `/proc` is missing | release run 2, option W on Windows (`m370m64-evidence/release-run-2/launcher-W-performance.md`, `launcher-W-faults.md`): "Not measured here: the user's PC (i7-13700F), the GPU, the Defender behaviour"; "processes left were NOT checked", and "not checked" in every row |
| release run 1, option A | `FAIL analysis isolated from gameplay: ... src/full-hand.js -> service; ... desktop/CaptureService.cs -> service` (16 Milestone 6.3 files: 15 in `src/`, and `desktop/CaptureService.cs`) | the check in `tools/m64-0370-tests.cjs` searched the text of each file for the bare substring `service` (the module name of `analysis/service.cjs`), so ordinary words ("the position-mapping service"), `solver-service.js`, `WorkbenchSolverService` and `CaptureService` all matched. The development rounds never started option A | candidate 2: the marks of `tests/isolation-0370m64.test.cjs` (Node-only modules as `analysis/<name>`, whole words) | candidate 2 failed review, see the next row |
| independent review of the candidate 2 repairs | the repaired check would have missed a real reference built from path segments or backslashes (`path.join(root, 'analysis', 'service.cjs')`, `Path.Combine(root, "analysis", "service.cjs")`, `analysis\\service.cjs`): the forms the Milestone 6.3 host and scripts use. The isolation test had the same gap; the check also read only the top level of `desktop/` | the marks named a Node-only module only as the literal text `analysis/<name>` | candidate 3: a Node-only module is also named by its file with the extension (`service.cjs`), and the analysis folder itself is a mark (the string `"analysis"`, or `analysis/` or `analysis\` after a path boundary; no Milestone 6.3 code file contains one). The check reads every Milestone 6.3 code file (386), as the isolation test does. Exported, and tested on 12 planted references (all reported) and 5 ordinary words (none reported) | option A PASS on the extracted candidate 3 (section 4); @@FIX-A@@ |
| release run 1, sustained jobs | `TypeError: Cannot read properties of undefined (reading 'join')`, `harness Node flags not found` | the release workflow reads `HARNESS_NODE_FLAGS` from `tools/m64-0370-tests.cjs`, which did not export it (the 6.3 runner does) | the 6.4 runner exports the 6.3 flags it already uses (`--min-semi-space-size=16 --max-semi-space-size=16`); a test runs the workflow's exact command | release run 2: the sustained jobs start their harness (@@FIX-S@@) |
| release run 1, options N and W | 39 of 39 fault cases: `no work artefact in the application folder`, listing the 8 example states of Milestone 6.3 (`examples/engine-fixtures/**/*.state`) | a case reported every `.state` file of the application folder dated after the case started. Candidate 1 dated its entries 2026-12-12 09:00, about 3 hours later than the option N and W tests (05:52 UTC; the run started at 05:50:34), so the extracted release's own files looked new. The development rounds ran the fault cases too (rounds 7 and 8), but on a tree unpacked from the 6.3 ZIP with Python's `zipfile`, which sets the file times to the time of unpacking | a case compares the folder with a list taken before it (path, time, size), whatever the clock; the ZIP stamp is 2026-12-11 12:00, and packaging refuses a stamp that has not yet passed in every time zone. Tests: the helpers with shipped files dated 6 hours ahead, and a real fault case run against such a folder (it fails if the case goes back to the clock) | release run 2: option N 207 passed, 0 failed (its job failed on the next row) |
| release runs 1 and 2, options A, N and W | the workflow's engine-process watch recorded 1 to 4 `mwcli` processes with no path and no SHA-256 (`mwcli 3488` with empty fields) and counted them as "any other" engine, which fails the job on its own | the watch polls every 100 ms and reads each process's path; a short `mwcli.exe` call has ended before its path can be read (`--build-id` takes about 14 ms on these machines, performance report). The fault cases' fake CLIs run under `node.exe`, and the modified copy of `mwcli.exe` is refused before it starts; every entry with a path was the bundled 5.35 program | the release workflow (not the package) turns on process creation auditing and, after the run, gives each watch entry without a path the program path from its Security event 4688 (same name and process id), and adds any engine process that only the events saw; every entry is then judged as before, by path and SHA-256. Simulated with mocked events in PowerShell 7.5 | @@FIX-W@@ |
| release run 3, option A | the watch listed `mwcli 6296` with the path `\Device\HarddiskVolume4\a\_temp\...\solvers\eightmax-5.35\mwcli.exe`, no SHA-256, "seen only in process creation event 4688", and counted it as "any other"; the tests had passed | event 4688 names a program by its NT device path, the watch and the judge by its drive path (`D:\a\_temp\...`), so the path matched neither allowed program and the file could not be hashed. The local simulation of the repair had used drive paths | the workflow turns device paths into drive paths with the device name of each drive (`QueryDosDevice`) before any comparison and prints the mapping; an unknown device path stays as it is and still fails. Tested on Linux with PowerShell 7.5 with a fixed device map on 7 paths: three device paths (one with a longer device number), a drive path, a `\\?\` path, an unknown device, empty (`release-run-3/device-path-test.ps1`, 0 failed) | @@FIX-D@@ |
| local check of candidate 2 | `hidePaths` named an application folder inside the temporary folder `<temp>/...` instead of `<app>` (an assertion of the fault test failed when the extracted ZIP was under `/tmp`) | the temporary folder was replaced before the application folder | the longest path is replaced first; the test now makes the temporary folder the parent of the application folder (it fails if the order is reverted) | section 4 |

## 4. Local runs (Linux development container)

| Run | Result |
|---|---|
| Candidate 1: Milestone 6.4 and release tests with the real Linux `mwcli` 5.35 and Playwright (`m370m64-evidence/final-linux-dev/`) | 234 tests, **234 passed**, 0 failed, 0 skipped (96 s) |
| Candidate 2, in the development tree (commit `8e4e791`), after the release-run-1 repairs (`final-linux-dev/...-rc2.tap`) | 237 tests (the 234 plus 3 new), **237 passed**, 0 failed, 0 skipped (67 s) |
| Candidate 2, in the ZIP extracted to a folder under `/tmp` whose path holds spaces and `é`, with the 8 shipped example states dated 6 hours ahead (`m370m64-evidence/release-candidate-2/`) | 237 tests: 234 passed, **3 failed** (the 3 browser tests; locale, see the candidate 3 row); with a UTF-8 locale the UI test file passed 4 of 4 (3 browser tests). The first package of candidate 2 also showed the `hidePaths` defect of section 3; repaired and repackaged |
| Candidate 3, in the development tree (commit `0ebd68b`), after the review repairs (`final-linux-dev/...-rc3.tap`) | 238 tests (the 237 plus 1 new), **238 passed**, 0 failed, 0 skipped (65 s), with the real Linux `mwcli` 5.35 and Playwright |
| Candidate 3, the committed ZIP extracted the same way (`m370m64-evidence/release-candidate-3/`) | startup checks (the startup mode of `tools/m64-0370-tests.cjs`, which option A runs; here with Node 22 on Linux, so the solver's build id was not run): **RESULT PASS**, "386 Milestone 6.3 files checked against 19 analysis module names and the analysis folder". Tests in the C locale: 238, 235 passed, **3 failed**: the 3 browser tests. The UI test file with a UTF-8 locale: **4 of 4 passed** (3 browser tests). `locale-experiment.txt` shows the cause: in this container's C locale Chromium (Playwright) does not take a chosen file whose path holds `é` (the status stays empty); a page under such a path works, and with C.UTF-8 all four combinations import. Windows paths are Unicode and the GitHub Linux runners use C.UTF-8; on Windows the section is a PC test |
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

Run [48941101832](https://github.com/derekwtgm/PTO/actions/runs/48941101832) scanned release candidate 2 (`d3b53717...`) and the 6.3 ZIP the same way (signature update from MMPC 36 s; engine 1.1.26110.6, signatures 1.465.53.0): passes A and B, exit 0 and no threats for both ZIPs and both extracted trees; pass C, save HRESULT 0x00000000, both files kept, SHA-256 unchanged after the save; Defender detections 0. Evidence: `m370m64-evidence/defender-rc2/`.

Run [48943737390](https://github.com/derekwtgm/PTO/actions/runs/48943737390) scanned release candidate 3 (`ca332358...`, the release) and the 6.3 ZIP the same way (signature update from MMPC 35 s; engine 1.1.26110.6, signatures 1.465.53.0 of 12/11/2026 18:53): passes A and B, exit 0 and no threats for both ZIPs and both extracted trees; pass C, save HRESULT 0x00000000, both files kept, SHA-256 unchanged after the save; Defender detections 0, Defender events 0. Evidence: `m370m64-evidence/defender-rc3/`.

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
