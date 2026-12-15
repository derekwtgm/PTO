# EightMax Test Workbench 0.37.0, Milestone 6.5: compatibility with 5.35, rollback to 5.1, engine replacement (deliverable 6)

## Summary

EightMax 5.36 produces the same bytes as 5.35 for every training that 5.35 completes. This covers states, node outputs, EV bits and
gain bits, and it was shown on the compatibility suite and on a small-budget sweep with 0 problems. The only allowed difference: where
5.35 stops at its memory limit, 5.36 may train further. For that reason 5.36 declares the 5.35 build in `resultCompatibleWith`, and the
Workbench may reuse cached 5.35 states with 5.36. The reverse is not allowed.

In the Workbench:
- 5.35 stays installed as a **legacy** engine.
- The unchanged EightMax 5.1 program stays in place as a **rollback** engine that is never chosen by default.
- An engine can be added, selected, replaced or rolled back with `ENGINES.cmd`, without rebuilding the Workbench.

**Status:** compatibility is shown on Linux and on Windows CI for the 5.36 solver tree. The Workbench side is shown on Linux and in the
final validation run 49566816623 of the release ZIP (RC2) on Windows CI. The linux job of run 49566816623 is FAIL, and the Linux-only reruns are CANCELLED (49595270742), INVALID (49627199083) and,
the third, PASS by the workflow's rule with a WARNING (49655342971).
- 5.36 Windows CI: the self-test fix worked (run 49527344216, round 4). Build, self-tests, `test_windows.ps1` (126/0/0) and compat
  PASS in rounds 4 and 5. The regression job FAILS in both rounds (round 5, run 49549142817: 904 passed, 18 failed, 112 skipped);
  0 of the 18 failures are attributed to the 5.36 program (section 2.1).
- The 4-hour Windows endurance in run 49566816623: **PASS** (240 min, 10667 jobs, 0 unexpected, orphans 0).
- The first Linux-only rerun, run 49595270742 (workflow fix c56aebe6): CANCELLED by the 150-minute job limit, not a test failure. 6.5 suite 1949 tests, 1895 pass, 0 fail, 2 cancelled (linked-analysis-0370m65 and solver-analysis-ui-0370m65 hit the 600 s per-file timeout under parallel load), 52 skipped; 6.4 suite 1718 tests, 1665 pass, 2 fail (capture-029 'host keeps ONE helper session per window', a JSON parse error, and the host-slots-0370m62 Mono desktop-host eight-slots test, 'condition not reached'; both files passed alone three times), 51 skipped; the raw runner log shows the 3 expected top-level RESULT: PASS lines (startup, suites, m64:all; with 1 SKIPPED and 1 NOT RUN item, not passes) and the engines mode's RESULT: FAIL for 2 NOT RUN items, as in run 49566816623; the workflow's own count did not run before the cancellation; re-run alone, capture-029, host-slots-0370m62 and linked-analysis-0370m65 passed three times each (cancelled 0); solver-analysis-ui-0370m65 was CANCELLED twice (5 pass, 1 cancelled: its real-engine 4K browser test hit the 600 s per-file timeout), not a pass, though the workflow logged it as pass; its third alone run was stopped by the job limit.
- The second Linux-only rerun, run 49627199083 (job limit raised to 270 minutes at 3a9e128b, nothing else changed): **INVALID**, not a pass: GitHub reports success, but the workflow judged a cancelled test as passed (workflow defect, fixed in dcf29f65). 6.5 suite 1950 tests, 1897 pass, 0 fail, 1 cancelled (solver-analysis-ui-0370m65), 52 skipped (0 for want of a real engine); 6.4 suite 1718 tests, 1666 pass, 1 fail (host-slots-0370m62 Mono eight-slots test), 51 skipped; host-slots-0370m62 passed alone three times in both trees; solver-analysis-ui-0370m65 alone was CANCELLED three times (5 pass, 1 cancelled each), wrongly logged as pass; the workflow's count read 3 of 3 top-level RESULT: PASS.
- The third Linux-only rerun, run 49655342971 (workflow fix dcf29f65: an alone pass needs exit 0, `# fail 0` and `# cancelled 0`; per-file timeout 1,800 s): **PASS** by the workflow's rule, with a WARNING (GitHub success; linux step exit 0). 6.5 suite 1950 tests, 1897 pass, 1 fail, 0 cancelled, 52 skipped (0 for want of the Linux engines set in CI, by the workflow's rule; 29 skip for want of the native engine EIGHTMAX_TEST_CLI, 6 for FFmpeg, 1 Windows only, the rest without a reason; skips are not passes); the real-engine 4K browser test of solver-analysis-ui-0370m65 (3840 x 2160 at 125 %) passed in the suite (ok 1515), the first CI pass of that test; the one failure is engine-manager-0370m65 'M6.5 timeout: a hanging engine and its child are killed by the bridge runner' (a killed process was still present at the check; the same failure as in run 49566816623), and that file passed alone three times (17 pass, 1 skipped (Windows only), 0 fail, 0 cancelled each); 6.4 suite 1718 tests, 1665 pass, 2 fail (capture-029 JSON parse error; http-029 'Address already in use'), 51 skipped; capture-029 and http-029 passed alone three times in both trees; the workflow's count read 3 of 3 top-level RESULT: PASS (startup, suites, m64:all; with 1 SKIPPED and 1 NOT RUN item, not passes); the engines mode printed RESULT: FAIL for 2 NOT RUN items, as in the earlier runs (outside the workflow's count). WARNING: the timeout test failed in 2 of the 4 CI suite runs under parallel load and in 0 of 360 local runs at 24-way parallelism; the test took 1,211 ms, so the bridge's 3,000 ms kill grace was never used, which means both processes had already closed their output pipes (a child left running would hold them open); the test's alive() already treats a zombie as gone, so the likely race is a process checked just before it became a zombie, or reaped between kill(pid, 0) and the /proc read (an ENOENT there counts as alive); the cause is not proven; a test fix (wait up to 2 s for the killed processes to go; a process that survives SIGKILL still fails) is written as EightMax-0.37.0-Milestone-6.5-proposed-fix-engine-manager-timeout-test.patch (the patched file passed locally, 15 pass, 3 skipped, 0 fail) and not applied, because it would change the RC2 ZIP.
- Local evidence, not CI: the real-engine 4K browser test of solver-analysis-ui-0370m65 (3840 x 2160 at 125 %), run alone with no 600 s cap in the Linux development container (pinned Linux 5.35, Linux 5.36 build 7f8469d8a33cab7f, Playwright Chromium): pass 1, fail 0, cancelled 0, 631 s (10 min 31 s).
- PC tests, NOT RUN: the engine install on Windows, the GPU on the RTX 4060 Ti, the 24-thread sweep, the 4K monitor check and the
  8-hour endurance.

Sources:
- 5.36 tree: `RELEASE-5.36.md`, `SOLVER-API-1.0.md`, `BUILD-5.36.md`.
- Workbench dev tree `b8d88a5`: `docs/ENGINES-0.37.0-M6.5.md`, `docs/QUALITY-0.37.0-M6.5.md` 5.2, `docs/POSTFLOP-0.37.0-M6.5.md` 7,
  `docs/STRATEGY-STORE-0.37.0-M6.5.md` 8, `docs/COVERAGE-0.37.0-M6.5.md` 2.2 and 3.5, `docs/DECISIONS62-0.37.0-M6.5.md` 7,
  `release-0370-m65.json`, `solvers/TRUSTED-ENGINES.json`.
- CI run records as listed in the release facts for this milestone.

## 1. What "compatible" means (API sections 3.3, 3.5, 5 and 6)

- **Old verbs unchanged:** every 5.35 verb keeps its arguments, output bytes and exit codes.
- **Same results:** for every training that 5.35 completes, 5.36 writes the same state bytes and answers `--node`, `--ev` and `--gain`
  with the same bytes.
- **Memory limit:** with reserved tables, 5.36 never charges the memory budget more than 5.35 would. A training that 5.35 stopped at
  its memory limit can therefore go further in 5.36 with the same budget. The state it stops with is that of an unstopped run of the
  deals it reached. `EIGHTMAX_RESERVED_TABLES=0` selects the 5.35 behaviour, for comparisons.
- **Reuse rule:** `resultCompatibleWith` may list only builds that the compatibility suite proved byte-identical. 5.36 lists 5.35
  (`2e68f567199245a4`); 5.35 lists nothing. The Workbench therefore reuses a cached 5.35 state with 5.36, but only when the cache
  record names a verified trainer of that build. It never reuses a 5.36 state with 5.35.

## 2. Evidence for 5.35 compatibility

### 2.1 In the 5.36 solver tree

| Check | Program and platform | Result | Source |
|---|---|---|---|
| Compatibility suite: 10 specs, 43 requests, expected values from 5.35 | 5.35 Linux (check of the record) | 54 of 54 PASS | RELEASE-5.36.md "Compatibility suite" |
| Same suite with `--ranges` | 5.36 Linux | 70 of 70 PASS (node outputs byte for byte) | same |
| Same suite | 5.36 Windows under Wine 9.0 | 70 of 70, functional evidence only (not a Windows result) | same |
| Small-budget sweep: 11 spec/deal pairs, 319 points, 5.35 against 5.36 and against 5.36 with reserved tables off | Linux, build `ef359583d4288fdc` | 0 problems. 5.36 never reached fewer deals; the same state wherever 5.35 completes. 5.35 stopped at 198 points; 5.36 went further at 90 of them and completed at 48. | RELEASE-5.36.md "Tests" |
| Release build against the release candidate (package S4): compatibility suite, heads-up solutions, MCCFR trainings | Linux, and Wine (functional only) | PASS: 70 of 70; 0 differences in 10 states, 21 node outputs, 11 `--ev` and 11 `--gain` results | RELEASE-5.36.md "Package S4" |
| Full regression with host tests (package S4) | Linux, release build `7f8469d8a33cab7f` | 1033 top-level tests: 995 PASS, 0 FAIL, 38 SKIPPED | RELEASE-5.36.md "Package S4" (g) |
| Self-test suites | Linux, release build | 8 suites, 247 of 247 passed | RELEASE-5.36.md, SOLVER-API 3.4 |
| Windows CI on the 5.36 branch, run 49526134330: `test_windows.ps1` | Windows runner | 126 passed, 0 failed, 0 skipped; host tests all pass (multiway bit-identical to JavaScript); compatibility against 5.35 succeeded | release facts (CI) |
| Windows CI `build-linux` job | clean runner | all four Windows programs rebuilt byte-identical | release facts (CI) |
| Windows CI run 49527344216, round 4 (fix of the self-test step, head 3c8b07e2) | Windows runner, build `7f8469d8a33cab7f` | build-windows, build-linux (byte-identical rebuild) and compat PASS; self-tests 47/48/49/57/571 exit 0 (fix worked); `test_windows.ps1` 126 passed, 0 failed, 0 skipped; regression suite **FAIL**: 898 passed, 24 failed, 112 skipped (hardware-dependent tests: 48 ran, 43 skipped) | release facts (CI) |
| Windows CI run 49549142817, round 5 (head 4edb3d77, CI environment only, outside the build fingerprint) | Windows runner, build `7f8469d8a33cab7f` | build, self-tests, `test_windows.ps1` (126/0/0) and compat PASS; regression suite **FAIL**: 904 passed, 18 failed, 112 skipped | release facts (CI); `release-5.36/WINDOWS-CI-REGRESSION-5.36.md` |

`RELEASE-5.36.md` was written before the CI runs. It says "A Windows run on real Windows or a hosted runner was NOT RUN". The CI runs
49526134330, 49527344216 and 49549142817 above came later. They are not recorded in the 5.36 release documents I read.

Round 5 adds to the CI environment only: the delivered Windows 5.13/5.14/5.15 `mwcli.exe` (SHA-256 pinned), LF line endings on
Python's streams, an empty `libdl.a` link shim and a diagnostics step. The Windows `mwcli.exe` SHA-256 is `3f50fa09...17bd` in every run.

The 18 regression failures of round 5 are classified in `release-5.36/WINDOWS-CI-REGRESSION-5.36.md` on branch `eightmax-5.36`:
- 16 are test-portability or test-assumption defects (CRLF, a program copied without `.exe`, the MinGW `--gc-sections` probe link,
  avx2 auto-selection by the dual-core build, the v55 desktop test missing `Documents` in the Windows save path); most are
  pre-existing in 5.35.
- 1 is known and pre-existing: the c1d520 native/js exploitability check, 8.674e-3 > bound 6.4495e-3, the same value as on Linux;
  29 of 30 checks passed.
- 1 is an open WARNING: the v52 native host study. `assert(!this.paused)` fires inside Node's own HTTP client (undici). The host's
  HTTP and study code are unchanged from 5.35. The cause is not established.
- 0 are attributed to the 5.36 program.

The tests were not corrected in 5.36: tests are part of the build fingerprint, and correcting them would give build
`90ac14308d948018` instead of `7f8469d8a33cab7f`. A patch is prepared for the next solver release. The regression job stays FAIL; it is
documented and not counted as a pass.

### 2.2 In the Workbench (Linux)

| Check | Result | Source |
|---|---|---|
| Reference games, 5.35 against 5.36 (5 games, every budget, 5 seeds) | Build `683c99a5df15e7a1` (development; superseded): byte-identical state files, 250 of 250 | QUALITY 5.2 |
| AKQ fixture, 100,000 deals, as recorded | Build `683c99a5df15e7a1` (development; superseded): 5.36 gives state SHA-256 `21a82c95...8411c`, the value recorded for 5.35 | QUALITY 5.2 |
| Linked preflop to flop: 5.35 (`--node` per seat) against 5.36 (`--ranges`) | Same stage-0 state and byte-identical range weights | POSTFLOP 7 |
| Strategy store, across builds | A 5.35 entry is reused by 5.36; a 5.36 entry is refused by 5.35 (`cache-incompatible`); one 5.35 chunk plus 5.36 chunks equals one 5.35 run (`fca90b26...`) | STRATEGY-STORE 8 |
| 134-cell sample at the 6.4 settings: preflop specs trained once at 20,000 deals | 54 of 54 have the SHA-256 the 6.4 PC recorded (the translator output is byte-identical to 6.4) | COVERAGE 2.2 |
| Engine manager: `--ranges` against the `--node` fallback with the real 5.36 Linux build | Bit for bit equal | ENGINES 11 |

### 2.3 The one intended difference: the table limit

On the first-integration tree at 2048 and 4096 MiB, 1 thread, 2,000,000 deals asked, run on CI (DECISIONS62 7, round a1). "(limit)" means the run stopped at the table limit:

| Engine | Memory | Deals reached | Rows | Table MiB |
|---|---:|---:|---:|---:|
| 5.35 | 2048 MiB | 731,132 (limit) | 10,632,932 | 1157.5 |
| 5.36 | 2048 MiB | 1,178,385 (limit) | 16,777,208 | 1590.1 |
| 5.35 | 4096 MiB | 1,528,538 (limit) | 21,359,965 | 2295.7 |
| 5.36 | 4096 MiB | 2,000,000 (completed) | 27,391,402 | 2718.6 |

- On 5.36 the limit is a power-of-two row count set by the memory argument: 2^24 rows at 2048 MiB.
- Why 5.35 stops at 731,132 deals is **not determined**. An instrumented run is NOT RUN, and DECISIONS62 classes the question as a
  WARNING. An earlier explanation was withdrawn.
- The development machine run of COVERAGE 3.5 also reproduces the release record: 5.35 stops at 731,132, and 5.36 completes 1,000,000.

## 3. Rollback to EightMax 5.1

- `native/mwcli.exe` (EightMax 5.1, build `7d08acc7eb4577ee`, SHA-256 `b3e675bf...2f72`) is **unchanged**: `release-0370-m65.json`
  `nativeEngine.changed: false`.
- Its engine folder `solvers/eightmax-5.1-rollback/` holds only a manifest and a README. The manifest points at the program where it
  lies (`filesRelativeTo: application`), so the program is not copied.
- Its status is **rollback**: never the default, used only when selected (`ENGINES.cmd select eightmax-5.1-rollback`).
- Its profile: 22 verbs, spec protocols 1, 3, 4, preflop roots only. Postflop routes need features 5.1 does not have and are refused
  with `engine-feature-missing`.
- `ENGINES.cmd rollback` returns to the engine that was in effect before the last selection. Without one, the answer is
  `engine-no-previous`.
- The 6.4 launchers and the 6.4 runner (`RUN-0370-MILESTONE6.4-TESTS.cmd`) still ship unchanged (`release-0370-m65.json` `testModes`).

## 4. Replacing the engine without rebuilding the Workbench

To add a compatible engine, for example a later 5.36 fix build:
1. Get the release folder and its `TRUSTED-ENGINES-ADDITION.json`.
2. Run `ENGINES.cmd install <folder> <addition>`.
3. Run `ENGINES.cmd select <id>`. This step is not needed if the new engine is the newest supported one, because it then becomes the
   default.

The install is atomic. Any failure restores the previous state: `engine-install-failed` with `rolledBack[]`. Afterwards,
`ENGINES.cmd rollback` returns to the earlier engine. The shipped trust store and the shipped engines are never changed or removed.
User installs go to the user data folder, so a read-only installation folder works.

For 5.36 itself no install is needed. The release program is bundled as `solvers/eightmax-5.36/mwcli.exe`, byte-identical to
`EightMax-Windows-5.36.zip`, and it is the default engine. The Workbench brings its own manifest and trust addition for the release
program, so that the install path can be tested with the real program (choice E / I of the 6.5 PC runner).

## 5. The combined package

`EightMax-Test-Workbench-0.37.0-Milestone-6.5.zip` (RC2, the current release ZIP):
- SHA-256 `441582d54785c96cb0fd0047f36ac65096a1b743ca0faa05681e332934444a65`;
- 102,291,740 bytes, 2299 entries, longest entry 120 characters;
- 1798 files byte-identical to 6.4, 501 new or changed;
- verified after extraction into a path with spaces;
- on PTO branch `workbench-0370-milestone-6.5` (commit `6f03ce7a`).

RC1 (SHA-256 `32db7fd7...`, commit `ed7c5a7a`) is superseded. Its final validation run 49540279653 found defects in the test harness
and the workflow, not in the analysis or the solver, and was cancelled. RC2 changes tools and tests only.

Defects found and fixed by CI:
- **Endurance orphan identity (harness):** the Windows 1-hour endurance of RC1 failed only on the "no orphan process" rule, with 492
  findings, all Windows system processes whose parent process ID Windows had reused from an ended engine process. The check used the
  ID only. RC2 uses ID + creation time; a new test covers the reused-ID case and the real-orphan case.
- **Cross-drive runner test (test):** the R-1/R-2 runner test put its fake tool in the temp folder on C: while the app was on D:
  (1817 passed, 1 failed in full m65 of RC1). RC2 creates the fake tool inside the app folder when temp is on another drive.
- **UI gate (workflow):** the UI gate counted a skipped test by its name. Fixed in commit `28578ba8`.
- **PowerShell array (workflow):** a PowerShell function returned an array. Fixed in commit `28578ba8`. The ui and clean jobs of RC1
  failed only by these two workflow defects; the tests themselves had 0 failures.
- **Workflow counting (workflow):** the linux job counted `RESULT: PASS` lines with `grep -c` and so included the indented nested
  6.4/6.3 runner lines (6 of 3). Fixed in commit `c56aebe6` (top-level `^RESULT: PASS` lines only); the linux job of run 49566816623
  still ran without this fix and FAILS for this reason; also, solver-analysis-ui-0370m65 was CANCELLED alone in that run (next item: cancelled-as-pass defect, fixed in dcf29f65).
- **Cancelled counted as pass (workflow):** the linux job (runs 49540279653, 49566816623, 49595270742 and 49627199083): an alone rerun of a failed file, and the 6.5 suite, were judged by `# fail 0` only; Node reports a test killed by --test-timeout as cancelled, so a cancelled test (solver-analysis-ui-0370m65) counted as a pass. Found after run 49627199083. Fixed in commit `dcf29f65`: an alone pass needs exit 0, `# fail 0` and `# cancelled 0`; the suite needs `# fail 0` and `# cancelled 0`; per-file --test-timeout 1,800 s (was 600 s), the largest per-test limit any test declares. The third Linux-only rerun (run 49655342971) with this fix: PASS by the workflow's rule with a WARNING (section 1).

It bundles:
- `solvers/eightmax-5.36/mwcli.exe`, byte-identical to the 5.36 release;
- 5.35 as legacy, 5.1 as rollback;
- its own Node runtime.

So it is the combined standalone package: no Python or Node installation is needed.

## 6. What was tested where

| Item | Linux (this container / dev) | Linux CI | Windows CI | Windows PC |
|---|---|---|---|---|
| 5.36 compatibility suite against 5.35 | PASS 70/70 | - | compat against 5.35: success (run 49526134330) | - |
| 5.36 regression with host tests (S4) | 995 PASS / 0 FAIL / 38 SKIPPED of 1033 | - | `test_windows.ps1` 126 / 0 / 0 (run 49526134330) | - |
| 5.36 self-test step fix | - | - | PASS: self-tests 47/48/49/57/571 exit 0 (run 49527344216) | - |
| 5.36 Windows regression suite | - | - | **FAIL**: round 4 898 passed / 24 failed / 112 skipped (run 49527344216); round 5 904 / 18 / 112 (run 49549142817); 16 test defects, 1 known pre-existing (c1d520), 1 open WARNING (v52), 0 attributed to 5.36 | - |
| Rebuild of the four Windows programs | - | byte-identical (`build-linux` job) | - | - |
| Workbench full Node suite (earlier development tree, before RC2) | 1949 tests: 1830 pass, 0 fail, 119 skipped | dev CI round 3: 254 tests, 249 pass, 0 fail, 5 skipped | - | - |
| Workbench endurance, 1 hour | - | round 2: PASS 11/11 | round 2: PASS 11/11 | - |
| Workbench release ZIP (RC2) final validation, run 49566816623 | Linux suite run locally on RC2, not part of this CI run: 1950 tests, 1786 passed, 0 failed, 164 skipped (engine variables unset) | linux job FAIL, by the counting defect and by a real CANCELLED test (solver-analysis-ui-0370m65, below): 6.5 suite 1950 tests, 1896 pass, 1 fail, 1 cancelled, 52 skipped; 6.4 suite 1718 tests, 1666 pass, 1 fail, 51 skipped; engine-manager-0370m65 and host-slots-0370m62 are load-sensitive and passed alone three times; solver-analysis-ui-0370m65 was CANCELLED alone three times (600 s per-file timeout), not a pass. Endurance Linux 1 h PASS (3979 jobs, 0 unexpected, orphans 0). First Linux-only rerun of RC2 (run 49595270742) CANCELLED at the 150-minute job limit (not a test failure); second (run 49627199083, limit 270 min) **INVALID** (a cancelled test was judged as passed; 6.5 suite 1950 / 1897 pass / 0 fail / 1 cancelled / 52 skipped); third (run 49655342971, fix dcf29f65) **PASS** by the workflow's rule with a WARNING (6.5 suite 1950 / 1897 pass / 1 fail / 0 cancelled / 52 skipped; the failed file engine-manager-0370m65 passed alone three times). Real-engine 4K browser test: passed in Linux CI for the first time in the 6.5 suite of run 49655342971 (1,800 s per-file limit; virtual display), besides the earlier local pass (631 s); on a real 4K monitor it is NOT RUN | package, pin536, ui (31 pass, 0 fail, 4 skipped), clean (its engine-install item NOT RUN), dialog, startup, profile, full m65 and m64, launcher S, 64N, 64I PASS; endurance Windows 1 h PASS (2151 jobs, 0 unexpected, orphans 0); launcher I and V exit 1 by design (items NOT RUN); 4-hour Windows endurance **PASS** (240 min, 10667 jobs, 0 unexpected, 11 of 11 rules, orphans 0) | - |
| Shipped engines verify on their platform, default 5.36 | files checked, then `engine-platform-mismatch` (by design) | - | pin536 PASS: `EightMaxBuild=7f8469d8a33cab7f` on Windows, program SHA-256 matches (run 49566816623) | NOT RUN |
| Engine install of the real 5.36 release program | accepted up to `engine-platform-mismatch` | - | - | **NOT RUN** (PC test) |
| 8-hour endurance, GPU on RTX 4060 Ti, 24-thread sweep, 4K monitor check | - | - | - | **NOT RUN** (PC tests) |

The Milestone 6.4 PC baseline remains the reference for the PC rows: 208 solver tests passed, 0 failed, 10 skipped; 23/23 independent,
19/19 reconstructed, 12/12 precomputed, 39/39 fault tests; CUDA and OpenCL detected. Milestone 6.5 has no PC results yet.

NOT RUN, SKIPPED, CANCELLED, INVALID and PENDING are not passes.

## 7. Limitations

- The coverage figures and the 62-decision study used 5.36 build `4ad76a7d1c929d0c`. Packages S3 and S4 show that the release build
  gives the same bytes on every output they compared, but those studies were not repeated on `7f8469d8a33cab7f`.
- The shipped `RUN-SOLVER-ANALYSIS.cmd` still runs the pinned 5.35 program. 5.36 is used through the engine manager (`ENGINES.cmd`,
  the 6.5 entry points, `--engine-manager`). See the Solver API and Engines report, section 9.
