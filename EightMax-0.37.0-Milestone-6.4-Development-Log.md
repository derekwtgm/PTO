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
| P1 | Solver assessment: 5.35 source, build, validation records, strategy coverage, compatibility, identity | done (`EightMax-0.37.0-Milestone-6.4-Solver-Assessment.md`) |
| P2 | Native solver interface for offline hand analysis: recorded hands, HandLedger reconstruction, 5.35 spec translation, mwcli bridge with limits and cancellation, precomputed-strategy source, independent action validator, result format with source labels | done; Linux dev and Windows CI |
| P3 | First integration test: 8-max tournament, 25 BB, 0.5/1, ante 0.1, pot 2.3, hero BB facing a raise; Workbench path vs standalone solver path | done; PASS on Linux dev and Windows CI (rounds 6-8) |
| P4 | Expanded offline validation and coverage report (6/8-max, tournament/cash, all positions, 5-100 BB, all streets, HU/multiway, all-in, 3/4-bet, ICM) | done (1034 cells; 134 native on Linux, 10 on Windows CI); postflop native results are not available at the budgets used |
| P5 | Solver Analysis section in the Workbench | done; browser tests on Linux dev; 4K view on the PC NOT RUN |
| P6 | Performance and fault tests (crash, timeout, missing files, invalid hands, corrupt responses) | done on Linux dev and Windows CI; PC, GPU and soak NOT RUN |
| R | Package, CI (Linux, Windows analysis jobs, 6.3 regression matrix, Defender), reports, publication | see checkpoint 5 and the validation report |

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

## Checkpoint 3 - 12 December 2026: recorded hands, translation and the first integration test on Windows

| Run | What | Result |
|---|---|---|
| [48905119396](https://github.com/derekwtgm/PTO/actions/runs/48905119396) | recorded-hand, hand-replay and hand-recorder tests with the bundled Node.js; identity and bridge again | 61 passed, 0 failed, 0 skipped; the three example hand files are reproduced byte for byte on Windows |
| [48912751744](https://github.com/derekwtgm/PTO/actions/runs/48912751744) | translator, decision validator, chart source and replay tests; translation of the quick scenarios checked against the bundled `mwcli.exe` | 50 passed, 0 failed; 15 of 15 engine node checks (20.3 s); chart coverage and chart hazard checks exit 0 |
| [48919754689](https://github.com/derekwtgm/PTO/actions/runs/48919754689) | first integration test on Windows (bundled `mwcli.exe`, Python reference spec), the standalone solver check, the solver launchers, analyzer, service and result tests | first integration PASS: 19/19 facts, 23/23 Workbench-vs-standalone comparisons, precomputed 12/12 (67.1 s). The trained state (`f69a794b…aa98`) and the four EV bits are identical to the Linux expectations. The node output differs only in its line end: `mwcli.exe` writes CRLF, the Linux build LF; with that one character the bytes are identical (`3bec7cce…ae8e` LF, `b32c6963…3952` CRLF, checked by computation). Tests: 39 passed, 1 failed, 4 skipped. The failing assertion expects "no solver" to refuse a native analysis; on Windows the bundled solver is present, so the analysis ran (exit 0) |

Found in this round and to be repaired: (1) the standalone check and the committed-expectation comparison must accept "identical apart
from the line end" explicitly and say so; (2) the analyzer test's "no solver" case must not depend on the platform; (3) the development
workflow judged its summary file with `grep`, but Windows PowerShell 5.1 writes that file in UTF-16, so the job showed success with a
failing test. The check now decodes the file and also honours an expected exit code per command; rounds 3 to 5 were re-checked from
their TAP files (37/37, 61/61, 50/50 passed, every command exit 0); (4) a native result stores the absolute path of `mwcli.exe`, which
in an exported result would show the user's folder name; it will store the path inside the application instead.

Training threads (Linux build, 4 vCPU, first-integration spot): with the default training streams the solver uses one thread whatever
thread count is requested (500,000 deals in 19.6 s at "2 threads"). With per-deal streams (`actionStreams` "deal", 8 deals per batch)
it uses the requested threads: 19.7 s on 1 thread, 13.9 s on 2, 10.4 s on 4, with an identical state at 1, 2 and 4 threads; that state
is a different (equally reproducible) sample from the default stream, so the default stays unchanged and the per-deal mode becomes an
explicit option.

## Checkpoint 4 - 12 December 2026: UI, expanded validation, performance and faults; independent reproduction; adversarial review

Built: the Solver Analysis section (`src/solver-analysis-ui.js`, wired into `dashboard.html` and `START.html`, guide
`docs/SOLVER-ANALYSIS-0.37.0-M6.4.md`), the coverage matrix (`tools/solver-coverage-0370m64.cjs`: 1,034 situations in 4 formats, every
position, 5-100 BB, every street, heads-up and multiway, all-in, 3-bet and 4-bet pots, BB ante, straddle, rake, ICM), the performance and
fault tools (`tools/solver-perf-0370m64.cjs`: 39 fault cases through the analyzer and the service), and their tests.

**Independent reproduction** (separate scripts, no Workbench code; kept in `m370m64-evidence/independent-reproduction/`): the 154
pre-action values of the recorded hand (14 actions x 11 fields) re-derived, its own spec, `mwcli` started directly. It got the same state `f69a794b...`, node bytes
`3bec7cce...`, frequency, EV, standard-error and fallback bits, and the same 2.0 BB chart values for all 169 classes. No difference.

**Adversarial review** of the whole Milestone 6.4 code: 46 numbered items in the fix record (an earlier count said 47): 23 fixed, 10
rejected with a reason, 13 deferred to the release record, Windows CI or the PC (`m370m64-evidence/adversarial-review/DISPOSITIONS.md`).
The fixes include:
- the rake cap by player count was dropped in the reconstruction, so a chart with another rake could match. It is kept now, and such
  charts are refused;
- an imported result with invented numbers was shown as VERIFIED. It is now `STRUCTURE VERIFIED - solver numbers NOT verified`, and the
  EV bits must equal the shown EVs;
- a chart class with reach 0 returned the codec's stored default (100 % fold) as a strategy. It is refused now;
- the service token is required on every GET (only `ping` is open);
- timeouts kill the process tree;
- the work and cache folders must be private;
- the program is re-checked (size, time, inode) before every start;
- `capsByPlayers` is honoured;
- a big-blind ante with a live seat below bb + ante is refused (`unsupported-ante-side-pot`);
- the chart tree cache is an LRU of 4;
- a cancel after completion keeps the result;
- the opt-in `streams: deal` training uses the requested threads;
- the comments no longer claim that 2 threads are used.

After the workflow, repaired here:
1. CRLF: `STANDALONE-SOLVER-CHECK.cmd` and the first-integration comparison accept the LF or the CRLF hash of the node output and say which.
2. The analyzer test's "no solver" case uses an empty `--solver-folder` (new command-line option), so it is the same on every platform.
3. Exported results and the performance report show the solver path relative to the application folder, never an absolute path.
4. **Untrained rows**: in the coverage run, 14 of the 77 native results counted as exact had an exactly uniform average (1/k for each
   action). Read in the 5.35 source (`native/explorer.hpp`), the average is the normalised stored sums, so a uniform row was only ever
   updated with the starting strategy. It is not a strategy. It is now refused as `strategy-not-trained` (no recommendation), and the
   coverage tool retries it at the larger budget. With the real solver: at 20,000 deals the straddled cash cell and the 10 BB BB-vs-CO
   cell are refused; at 100,000 deals both give non-uniform strategies. No result lay between: none was within 0.02 of uniform without
   being exactly uniform.

Milestone 6.4 tests with the real Linux solver before these repairs: 214 tests, 210 passed. The 4 failures were the 3 release-record
tests (the record was not generated yet) and the first integration test, which my path change had broken: the standalone run was given
the display path. Both were repaired; the reruns are in the next checkpoint.

The reruns after these repairs: the Milestone 6.4 suite with the real Linux solver passed 214 of 214 (Linux dev).

## Checkpoint 5 - 12 December 2026: development rounds 7 and 8, the 6.3 regression, report verification

| Run | What | Result |
|---|---|---|
| [48934878880](https://github.com/derekwtgm/PTO/actions/runs/48934878880) round 7 | the release-candidate overlay on the 6.3 package: the 18 Milestone 6.4 test files and the 6.3 / 4.0 release and isolation tests (Linux with the Linux mwcli; Windows with the bundled `node.exe` and `mwcli.exe`), plus 9 tool commands on Windows: first integration, standalone check, the four `RUN-SOLVER-ANALYSIS.cmd` modes, verify-examples, a 10-cell native coverage subset, the performance and fault tools | Linux: 234 tests, 230 passed, **1 failed**, 3 skipped (Playwright). Windows: 234 tests, 222 passed, **1 failed**, 11 skipped. Every Windows command OK: first integration PASS (70.4 s); standalone check RESULT OK; 39 fault cases held; the performance figures in the performance report |
| [48936809278](https://github.com/derekwtgm/PTO/actions/runs/48936809278) round 8 | the same, plus `verify-result --recompute` of the committed Linux result on Windows (the fault and performance commands were not repeated) | Linux: 234 tests, 231 passed, 0 failed, 3 skipped (Playwright). Windows: 234 tests, 223 passed, 0 failed, 11 skipped; all 9 commands OK; the recompute gave VERIFIED with the node output "identical apart from the line ends" |

The two round 7 failures and their repairs (commit `3bab963b`):
1. Linux CI runner, first integration test: one Holm-adjusted p-value in the EV output printed as `0.006107846109778493` against the
   committed `...494`. Every EV bit, the state and the node output were identical. mwcli computes its inference statistics with the C
   library's `erfc`, `pow`, `log`, `sin` and `cos`, which may round the last binary place differently. Repaired: in
   `hands[].multipleComparisons` and `hands[].bounded` only, a number may differ by at most 1e-12 relative; each such value is listed.
   Everything else must still be identical.
2. Windows, analyzer command-line test: `identity` was expected to find no solver, but the bundled `mwcli.exe` verified. Repaired:
   `identity` accepts `--solver-folder`, and the test checks the bundled solver on Windows and its absence elsewhere.

Found while reviewing round 7 and repaired before round 8: `verify-result --recompute` compared the raw node-output hash, so a result made
on Linux would have failed on Windows on the line end alone. Results now also store `nodeOutputSha256Lf`, and the recompute compares
that (older results: the raw hash). Round 8 confirmed it on Windows.

The 9 Windows skips in both rounds that need explaining: 5 tests need the Linux mwcli (`EIGHTMAX_M64_MWCLI`), and their Windows
counterparts ran as commands; 3 browser tests need Playwright (not installed on either CI runner; they passed on Linux dev); 1 test reads
`/proc`, 1 checks POSIX permissions, and 1 runs only off Windows. Skipped tests are not counted as passed.

**Milestone 6.3 regression on the 6.4 tree** (Linux dev, 182 test files): 1,500 tests, 1,382 passed, 0 failed, 118 skipped. By name and
outcome identical to the 6.3 suite on the 6.3 tree. The 118 skips are the same in both and need Windows programs, Mono, .NET,
PowerShell or the 5.1 engine (`m370m64-evidence/regression/README.md`). They are NOT counted as passed; the final Windows CI runs them.

**Report verification.** Every number and factual statement in the seven 6.4 reports was checked against the evidence files and the
code by three independent checkers and a completeness critic (466 statements checked). They raised 77 problems (some twice); all were
corrected or given a source, except those that need the release itself (the ZIP hash, the Defender scan, the published evidence folder
and the validation report), which are filled in at publication. Among
them: 762 (not 752) cells without an exact chart; 900 (not 890) cells checked at levels 1 and 2 only; the engine does accept postflop
roots (only the Workbench translator does not build them); the spec byte difference between the Workbench and the Python reference is
number formatting, not bet order; the adversarial review record has 46 items, not 47; the Windows CPU model varies between CI runs.
Evidence added for statements that had none: the exact decision-point count (`hand-replay/decision-point-count.json`, 4,291), the
independently trained state (`independent-reproduction/run-mine/state-sha256.txt`, `f69a794b...`), the review dispositions, and the
CRLF check of the Windows stability output.

Also repaired: the performance tool printed "Not measured here: the Windows mwcli.exe" even when it ran with it, and showed "0
processes left" on Windows where it cannot check processes; it now says "not checked". The launcher, read-me and PC instructions now
give the same time estimates.

Next: package the release, run the final Windows CI (every 6.3 mode the CI can run, the 6.4 modes) and the Defender scan, write the
validation report, publish.

## Checkpoint 6: release run 1, its repairs, release candidate 2

Release candidate 1 (`59d3c0d9...`, commit `12971171`) was committed with the final CI and Defender requests. The Defender scan
([48938363915](https://github.com/derekwtgm/PTO/actions/runs/48938363915)) found no threats. Release run 1
([48938363920](https://github.com/derekwtgm/PTO/actions/runs/48938363920)) found three defects in the Milestone 6.4 test tools and one
in the workflow. The development rounds had not met them: they ran on a tree unpacked from the 6.3 ZIP with Python's `zipfile` plus the
overlay (every file dated at the time of unpacking), not on the extracted release ZIP, and they never started option A or a sustained job.

| Failure | Cause | Repair |
|---|---|---|
| option A: `analysis isolated from gameplay` reported 16 Milestone 6.3 files `-> service` (15 in `src/`, and `desktop/CaptureService.cs`) | the runner's check searched the text of each file for the bare substring `service`, the module name of `analysis/service.cjs`; ordinary words, `solver-service.js`, `WorkbenchSolverService` and `CaptureService` all matched | candidate 2: whole-word marks as in the isolation test (Node-only modules named with their folder, UMD globals); candidate 3 widened them (checkpoint 7) |
| every 6.4 sustained job: `harness Node flags not found` | the workflow reads `HARNESS_NODE_FLAGS` from `tools/m64-0370-tests.cjs`, which did not export it | the runner exports the 6.3 flags it already uses; a test runs the workflow's exact command |
| options N and W (and `full (m64)`): 39 of 39 fault cases `no work artefact in the application folder` | a case reported every `.state` file dated after it started; the ZIP dated its entries 2026-12-12 09:00, about 3 hours later than the option N and W tests (05:52 UTC), so the release's own 8 example states looked new | a case compares the folder with a snapshot taken before it; the ZIP stamp is 2026-12-11 12:00 and packaging refuses a stamp that is not yet past in every time zone; tests with shipped files dated 6 hours ahead |
| options A, N and W: the engine-process watch listed 1, 4 and 3 `mwcli` entries with no path and counted them as "any other" engine | the process ended after the watch had listed it and before its path could be read; inferred, most likely the short `mwcli.exe` calls (`release-run-1/engine-watch-A-N-W.txt`) | the workflow, checkpoint 7 (seen again in release run 2) |

Release run 1 was cancelled once its short jobs had finished: 26 jobs failed, 11 passed, 12 were cancelled (among them `full (m63)`,
the Linux suite and Milestone 6.3 launcher modes). A cancelled job has no result.

Candidate 2 was then tested as the user will get it: extracted under `/tmp` into a path with spaces and `é`, with the example states
dated 6 hours ahead by hand (not recorded). That found a fourth, small defect: `hidePaths` named an application folder inside the temporary
folder `<temp>/...` instead of `<app>` (that output was not saved). The longest path is now replaced first. The 3 browser tests failed there only because this container runs in the C
locale (checkpoint 7 records the experiment); with a UTF-8 locale the UI test file passed 4 of 4 (3 browser tests).

Candidate 2: `d3b5371767997805fc734da1d399e7bcc8d225403345bf12969de2a52895ceac`, 87,087,918 bytes, `verify` ok (a second packaging
with the same hash was not recorded). Linux dev (commit `8e4e791` of the development tree, before the `hidePaths` repair of commit
`2622723` that the packaged candidate 2 contains): 237 of 237 passed, 0 skipped (the 234 plus 3 new tests).

## Checkpoint 7: independent review, release run 2, the watcher, release candidate 3

An independent review of the candidate 2 repairs (a code reviewer and a claims checker) ran while release
run 2 started.

- **Code review.** One defect: the whole-word marks named a Node-only module only as the literal text `analysis/<name>`, so a real
  reference built from path segments or backslashes (`path.join(root, 'analysis', 'service.cjs')`, `Path.Combine(root, "analysis",
  "service.cjs")`, `analysis\\service.cjs`), the forms the 6.3 host and scripts use, would have passed. The isolation test had the
  same gap, and the check read only the top level of `desktop/`. Smaller points: the tests carried a copy of the pattern instead of
  the code's own; the `hidePaths` test would not fail if the order were reverted; no test ran a whole fault case with a future-dated
  shipped state; a comment on the stamp guard named the wrong time zone. All were repaired.
- **Claims check.** 168 statements of the candidate 2 texts against the evidence (`report-checks/candidate-2-claims-check.json`; the code review is `candidate-2-code-review.json`). Wrong: the candidate 2 size (87,087,918 bytes, not
  87,087,728); "15 files" (16); the request said "file names" (the check read file contents). Misleading or unsupported: the cause
  ("bare word" for a substring match), the watcher failures left out, "a checkout" for the zipfile tree, the commit of the 237 run,
  "4 browser tests" (3 among 4 UI tests), the time difference, "failed" for a cancelled run, the 12 cancelled jobs, the Version and
  Source rows, the evidence README, and two claims without evidence (option A on candidate 2; the locale experiment). The texts were
  corrected; option A was run on candidate 3 and the locale experiment is now a script with saved output.

Candidate 3 repairs the isolation check: a Node-only analysis module is also named by its file with the extension (`service.cjs`); the
`analysis` folder is a mark in quotes or before a path separator; every Milestone 6.3 code file listed in the 6.3 `SHA256SUMS.txt` is
checked (386 files: gameplay, input, capture, simulator, the desktop host and its sub-folders, earlier tools), apart from evidence,
tests and the 3 files that wire the Solver Analysis section in (`dashboard.html`, `START.html`, `tools/build.py`). Planted files: 12 files with a reference were all reported; 5 files with look-alike names and ordinary words were not.

Release run 2 ([48941101844](https://github.com/derekwtgm/PTO/actions/runs/48941101844), candidate 2) passed plan, package, dialog,
startup, profile, probe and options A, J, L and U. Options N and W failed on the engine-process watch alone (3 and 1 entries without a
path); their tests passed (N 207 passed, 0 failed, 10 skipped, first integration identical; W 39 fault cases, 0 failed). At the cancel,
7 of the 22 Milestone 6.4 sustained jobs had started and were inside their sustained step (3 to 22 minutes; in run 1 that step failed at
once); the other 15 had not started. The run was cancelled for candidate 3.
Defender 2 ([48941101832](https://github.com/derekwtgm/PTO/actions/runs/48941101832)) found no threats.

The watcher: every entry that had a path was the bundled 5.35 `mwcli.exe` with its SHA-256; the processes without a path ended after the
watch had listed them and before their path could be read. Inferred, not observed: most likely short calls (`--build-id` takes about
15 ms: median 14.96 ms over 10 calls, release run 2 option W performance report). The release workflow now turns on process-creation auditing and reads the
Security 4688 events of the test window: an entry without a path gets the path of its creation event when exactly one path is
recorded for that process id, and an engine process seen only in the events is added. The judgement is unchanged: any entry that is
not the allowed program, or still has no path, fails the job. No package file changed for this.

Candidate 3: `ca33235873cead3f863b8ad222825b07eac89936670eba32a6a028ce408ec28a`, 87,090,242 bytes, `verify` ok (a second packaging
was not recorded); it differs from candidate 1 in 7 entries (`SHA256SUMS.txt` and 6 test tools and tests). Linux dev (commit `0ebd68b`):
238 of 238 passed, 0 skipped. The committed ZIP extracted under a path with spaces and `é`, example states dated 6 hours ahead by hand (not recorded):
startup checks PASS (386 files); tests in the C locale 235 passed, 3 failed (the 3 browser tests); the UI test file in a UTF-8 locale
4 of 4. The locale experiment: in the C locale Chromium does not take a chosen file whose path holds `é`; a page under such a path
works; with C.UTF-8 all four combinations import.

Release run 3 ([48943737395](https://github.com/derekwtgm/PTO/actions/runs/48943737395)) and Defender 3
([48943737390](https://github.com/derekwtgm/PTO/actions/runs/48943737390)) started on commit `e96853b6`.

## Checkpoint 8: release runs 3 and 4, the watcher review, the claims check, release candidate 4

Release run 3 ([48943737395](https://github.com/derekwtgm/PTO/actions/runs/48943737395), candidate 3) failed option A on the watch
alone; its tests passed (RESULT: PASS). The watch entry `mwcli 6296` had the path `\Device\HarddiskVolume4\a\_temp\...\solvers\eightmax-5.35\mwcli.exe`
from its event 4688, "seen only in process creation event 4688", and no SHA-256: the event names a program by its NT device path, the
watch by its drive path, and the first local simulation (not saved) had used drive paths. The workflow now turns device paths into drive paths with the
device name of each drive (`QueryDosDevice`) and prints the mapping; an unknown device path stays as it is and fails (commit `3c2da661`;
`release-run-3/device-path-test.ps1`, 7 paths, 0 failed). Run 3 was cancelled at 06:55 UTC: 4 jobs passed (plan, package, startup,
profile), 1 failed (option A), 44 were cancelled. Defender 3 ([48943737390](https://github.com/derekwtgm/PTO/actions/runs/48943737390))
found no threats.

Release run 4 ([48944151842](https://github.com/derekwtgm/PTO/actions/runs/48944151842), commit `3c2da661`, candidate 3) passed plan,
package, dialog, startup, profile, probe, options A, J, L, U, V (3840 x 2160, 125 %) and W, the full acceptance launcher on the 6.3 and on
the 6.4 ZIP (144 checks passed, 0 failed, 5 skipped each, as in the 6.3 release) and the sustained job t8-8x30 (8 tables, 30 minutes, all
faults: PASS with 1 warning, 1 sent action uncertain or not confirmed), the first Milestone 6.4 sustained job in any run to run its sustained test to the end and pass (`release-run-4/`).
It was cancelled at 07:28 UTC for candidate 4: 15 jobs passed, 1 failed, 33 cancelled. The watch worked on Windows: option A 1 entry
without a path resolved from event 4688 (drives `C: = \Device\HarddiskVolume3; D: = \Device\HarddiskVolume5`); option W 253 entries
(2 resolved, 21 seen only in the events), every one the bundled 5.35 program with its SHA-256, 39 fault cases, 0 failed; option U 402
entries, all the bundled 5.35 program, expanded validation 1034 cells (1024 exact, 4 approximate, 6 unsupported), native 134 of 134.
Option N failed: its tests passed (RESULT: PASS, first integration identical 19/19 facts and 23/23 comparisons), but one of its 120 watch
entries was `C:\Users\RUNNER~1\AppData\Local\Temp\m64-ident-real-HTPAU1\mwcli.exe`, seen only in the events and without SHA-256. The
solver-identity test had started `--build-id` on an exact copy of `mwcli.exe` in a temporary folder and deleted the folder straight after.
The watch was right to refuse it. Candidate 4: the test checks the exact copy by its SHA-256 without starting it; the one-byte-changed
copy is still refused before it starts.

An independent review of the repaired watch (`report-checks/candidate-3-watcher-review.json`) raised 7 findings (4 risks, 3 nits), none a
definite defect. The release workflow was hardened for all but one: the Security log is set to 1 GiB; every distinct program path per
process id from the events is judged (each program recorded for a reused process id is judged on its own; one that is not an allowed program fails); the job fails if the oldest event left is later
than the start of auditing, or if an allowed program lacks its pinned SHA-256 before or after the tests; an unreadable event is counted
and skipped; the exit code of `auditpol` no longer leaks; the 5.1 count is computed directly. A program file swapped between the test
and the hash is narrowed by the before-and-after hashes, not closed. Ten scenarios run in PowerShell 7.5 on Linux with mocked processes
and events (among them the option N case with and without the temporary copy, a wrapped log, a reused process id): 0 failed
(`watcher-simulation/`); the 1 GiB log setting, the `auditpol` exit-code reset and the pinned-hash checks were not simulated. The Defender script removes every exclusion of the runner image before pass A: in Defender runs 1 to 3,
passes A and B ran with `C:\` and `D:\` excluded, relying on `MpCmdRun -DisableRemediation` ignoring file exclusions. Its helper `Clean`
is renamed `HideRunner`, because PowerShell 7.3 and later (which added the `clean` block) parse `clean` as a keyword (Windows PowerShell 5.1, which the
workflow uses, does not); with PowerShell 7.5 the old script does not parse and the new one does (`release-run-5/workflow-parse-check.txt`).

A claims check of the candidate 3 texts (`report-checks/candidate-3-claims-check.json`: 292 statements, 17 problems) found wrong or
unsupported wording, corrected here and in the validation report: the watch failures of runs 1 and 2 were not "alone" in run 1; the
isolation check matched a bare substring, not a word; the cause of the pathless entries is inferred, not observed; 7 of the 22 6.4
sustained jobs had started at the cancel of run 2; `--build-id` takes about 15 ms (median 14.96 ms over 10 calls); the second packaging
and the re-dating of the example states were not recorded for candidates 2 and 3 (they are for candidate 4); the real fault-case test
was added in candidate 3; and the Defender exclusions above. The run 1 watch lines are now saved (`release-run-1/engine-watch-A-N-W.txt`).

Candidate 4: `adb50299cfc19cf6a51db3b472bff413de1e2fd3e53883e051844b52ee4b2fe2`, 87,090,429 bytes, 1,882 entries, packaged twice from
development commit `e624eb6` with the same SHA-256 and size (`release-candidate-4/reproducibility.json`), `verify` ok. It differs from
candidate 3 in 2 entries (`SHA256SUMS.txt`, `tests/solver-identity-0370m64.test.cjs`). Linux dev: 238 of 238 passed, 0 skipped. The
committed ZIP extracted with `unzip` into a path with a space and `é`, the 8 example states dated 6 hours ahead (recorded): startup
checks PASS; tests in the C locale 235 passed, 3 failed (the 3 browser tests, locale); the UI test file in a UTF-8 locale 4 of 4.

Commit `aa5be198` (candidate 4, the hardened release workflow, the Defender script and the reports) started release run 5 and Defender run 4.

## Checkpoint 9: release runs 5, 6 and 7, Defender 4, the release

Defender run 4 ([48947273682](https://github.com/derekwtgm/PTO/actions/runs/48947273682), `aa5be198`) removed the runner image's exclusions `C:\` and `D:\` before pass A and found no threats in
passes A, B and C for candidate 4 and the 6.3 ZIP (`defender-rc4/`).

Release run 5 ([48947273685](https://github.com/derekwtgm/PTO/actions/runs/48947273685), `aa5be198`, candidate 4), the complete matrix: 47 of 49 jobs passed. The two failures were in the CI workflow:
- Option N: its tests passed (RESULT: PASS, first integration identical), but the watch listed `mwcli 2092` with the program
  `C:\Windows\SYSTEM32\ntdll.dll`; the creation event of process id 2092 named the bundled 5.35 program. The watch had read the program
  with `Get-Process` (`.Path`, the first entry of the module list); inferred: read before the process's module list named its program.
  Repair (release workflow only, commit `baefb4c3`): the watch reads each engine program with `QueryFullProcessImageName`; an Add-Type
  failure is written to a file and printed. Every PowerShell step of the workflow parses in PowerShell 7.5 and the declaration compiles
  (`release-run-5/workflow-parse-check.txt`).
- Option V: the 4K step could not reach the driver vendor (4 attempts, `Unable to connect to the remote server`); the display stayed
  1024 x 768 and the runner refused to play.

Release run 6 ([48948196673](https://github.com/derekwtgm/PTO/actions/runs/48948196673), `baefb4c3`) ran every option that starts the 5.35 solver again on the same ZIP (A, I at 100 % and 125 %, N, U, W):
all passed; option N 115 engine processes, all the bundled 5.35 program, no `ntdll.dll` entry. Release run 7 ([48950255585](https://github.com/derekwtgm/PTO/actions/runs/48950255585), `79e519cb`) ran
option V: the driver was downloaded at the first attempt, Windows reported 3840 x 2160 at 125 %, PASS.

Also from run 5: all 24 sustained jobs passed (t6-time-2x40 and t8-time-2x40 with a warning each; options K and P had 2 and 4 runs with a warning of
the same kind, 8 in all, as in the 6.3 final run), totals of the 20 matrix workloads
28,261 actions attempted and 27,880 confirmed against 6.3's 28,209 and 27,833; the Linux complete suite had one failure under the
parallel load in both trees (the Mono timing test of `host-slots-0370m62`), which passed alone 3 of 3; the probe answered all 336,282
requests. Option U on Windows ran all 134 native cells of the expanded validation, identical to the Linux results apart from the
program, the machine, the timings, the CPU seconds (not recorded on Windows), mwcli's peak memory and the node-output hash (expected:
the CRLF line end, not checked for these cells; `release-run-6/coverage-all-fields.txt`); option W of run 6 repeated the performance and fault measurements on the release ZIP (performance report).
The first integration test passed identically six times on the release ZIP on Windows (options N and I of runs 5 and 6).

A claims check of the candidate 4 texts (`report-checks/candidate-4-claims-check.json`: two checkers with 320 and 214 statements and a
completeness critic, 24 problems in its confirmed list) led to corrections in the README, the validation report, this log and the
evidence README; two wording points of the release workflow are recorded as open (validation report, section 8), because changing the
file would have meant testing it again. 

A final check of the texts added for the release (`report-checks/final-claims-check.json`: three checkers with 114, 405 and 205
statements and a completeness critic with about 150 of its own, 18 problems in its confirmed list, 2 findings dropped with reasons) led
to these corrections: options K and P had runs with a warning (2 and 4; 8 runs in all with the two matrix runs, as in the 6.3 final
run; their runner summaries list them as PASS, the job logs and result files as warnings); option U on Windows also differs from Linux
in the program, the machine and mwcli's peak memory per cell, and the CRLF cause of the hash difference was not checked for those
cells; the Xeon Platinum 8370C was missing from the CPU models; the probe's machine CPU range covers only the probes under load (idle
57.8 to 68.5 %); plan and package also ran in run 6; only the 22 Milestone 6.4 sustained jobs test the harness flags repair; the build
identity now records the package's own status (acceptance open until the PC tests); the README names the jobs that test the 6.3 ZIP;
the performance report no longer calls the run 6 service slopes "no measurable trend" and labels the CPU as the inferred cause
of the timing difference; the validation report's section 5 lists every later claims check of the texts; and a package excerpt was added to the evidence. A
verifier of these corrections (96 statements, 12 problems; `final-claims-check.json`, `correctionsCheck`) led to further evidence files
(`release-run-5/warnings-K-P-probe.txt`, the complete `package-excerpt.txt`, the idle CPU line of `probe-summary.txt`,
`release-run-6/coverage-all-fields.txt`) and wording corrections: the CPU seconds that option U does not record on Windows, the probe
load's one uncertain action, the jobs that also test the 6.3 ZIP (named in the README and the build identity), and the scope of each
later check in section 5. A last verifier of those changes and of the integration report's new sections 9 and 11 (74 statements, 6
problems; `lastChangesCheck`) led to the per-run result counts of options K and P (`release-run-5/warning-results.txt`), the
wording that the harness stopping its table caused none of the uncertain actions (the cause of each is not recorded otherwise), the
probe row's order, the Playwright version as the one installed, the deal stream as already offered, and the PC instructions' note on
option U on Windows.
