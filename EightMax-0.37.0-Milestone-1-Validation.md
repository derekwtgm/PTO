# EightMax Test Workbench 0.37.0 Milestone 1 - Validation

This is the **repository copy**, which includes the Windows CI evidence. The copy inside the ZIP
(`docs/EightMax-0.37.0-Milestone-1-Validation.md`) records only the validation before packaging, because a ZIP cannot
contain the results of tests run on itself.

**Release ZIP tested:** `EightMax-Test-Workbench-0.37.0-Milestone-1.zip`, SHA-256
`3db310e0979aafdd8e794589d6203515b485c30dac4b2a4cd347becba4042d8b`, 1,507 entries. Every CI job checked this hash
before using the ZIP.

**Where the tests ran**

* **Linux:** a cloud container, and GitHub-hosted `ubuntu-latest` with Mono, Xvfb and Openbox.
* **Windows:** GitHub-hosted `windows-latest` virtual machines. These are not your computer.
* **Your PC:** nothing has run on it. The target PC (Windows 11 Home, i7-13700F, 16 GB, RTX 4060 Ti, 3840 x 2160 at
  125 %) has **not** run this release. 3840 x 2160 is not available on the hosted runners.

## 0. Summary

| Area | Result | Where |
|---|---|---|
| Package verification (fresh extraction, manifest, integrity, executables identical to 4.0, no 5.24 file) | PASS | Linux, run 47154649614 and 47158393195, job `package` |
| `RUN-0370-MILESTONE1-TESTS.cmd F` at 100 % display scaling | PASS: startup 6/6; architecture 40/40; compatibility 192/192 (0 skipped); diagnostic ZIP written; 0 files created or changed in the application folder | **Windows**, run 47154649614, job `launcher (100)` |
| `RUN-0370-MILESTONE1-TESTS.cmd F` at 125 % display scaling | PASS (same counts) | **Windows**, run 47154649614, job `launcher (125)` |
| Engine processes during the Milestone 1 tests | only the bundled EightMax 5.1 `native\mwcli.exe` (SHA-256 `b3e675bf...2f72`), 2 processes started by the unchanged Milestone 4.0 `solver-tree` suite; **no other engine process, no EightMax 5.24** | **Windows**, same jobs |
| Application startup (`RUN-0362-MILESTONE3.1-TESTS.cmd B`) | PASS: environment 9, integrity 10, dependencies 6, host start 86 (5 skipped), cleanup 3 | **Windows**, run 47154649614, job `startup` |
| Full acceptance (`RUN-0362-MILESTONE3.1-TESTS.cmd C`), 0.37.0 | **PASS: 143 passed, 0 failed, 0 warnings, 5 skipped**. Unit 1,084 / 0 / 47 skipped; lifecycle A-K 13/13; gameplay T1-T6 + T5P 9/9; multi-table 1, 2, 5, 8 tables 6/6 | **Windows**, run 47154649614, job `full (m1)` |
| Full acceptance, Milestone 4.0 ZIP (baseline, separate machine, same run) | PASS: 143 / 0 / 0 / 5. Unit 1,044 / 0 / 47 skipped | **Windows**, run 47154649614, job `full (m40)` |
| Linux complete suite (concurrency 4, Mono + Xvfb), 0.37.0 vs 4.0, three runs | 1-2 intermittent failures per tree per run, all in unchanged desktop-host and driver files, in **both** trees. Every failing file passed 3 of 3 times alone in both trees | Linux, runs 47153209422, 47154649614, 47158393195 |
| Milestone 1 runner, mode `all`, from the ZIP | PASS | Linux, runs 47154649614 and 47158393195 |

**Results**

* Results are on the branches `m1-0370-results/<run id>-<job>` (SHA256SUMS, TAP files, SUMMARY.txt, diagnostic ZIPs,
  display records and engine-process records), and in the job logs on github.com/derekwtgm/PTO/actions.
* Every run named above has finished.
* Run 47154649614 is marked "failure" only because of its Linux job (section 4.3). Every Windows job of that run
  passed.


## 1. Tests executed (Linux, development tree, before packaging)

| Suite | Tests | Passed | Failed | Skipped |
|---|---:|---:|---:|---:|
| Complete Node regression suite, Milestone 4.0 baseline tree (unmodified) | 1,091 | 994 | 0 | 97 |
| Complete Node regression suite, 0.37.0 Milestone 1 tree (first run) | 1,131 | 1,033 | **1** | 97 |
| `tests/release-0370m1.test.cjs` after the fix below | 5 | 5 | 0 | 0 |
| Milestone 1 runner, mode `all` (startup verification) | 6 checks | 6 | 0 | 0 |
| Milestone 1 runner, mode `all` (architecture: 5 suites) | 40 | 40 | 0 | 0 |
| Milestone 1 runner, mode `all` (backward compatibility: 19 Milestone 4.0 suites) | 192 | 191 | 0 | 1 |

### 1.1 The one failure and its fix

The one failure in the first full run was the new test "runner: positions mode writes SUMMARY.txt...".

* **Cause:** the Milestone 1 runner, when itself started from inside `node --test`, passed `NODE_TEST_CONTEXT` to the
  suites it starts. Node then skips their files ("node:test run() is being called recursively"), so every suite
  reported no result.
* **Fix:** the runner now removes `NODE_TEST_CONTEXT` from the environment of the suites it starts.
* **What was not changed:** no test expectation was changed. The test now passes.
* **Effect on the Windows launcher:** none. The launcher never sets this variable, so it was not affected.

### 1.2 Windows CI run 47153209422 (first package) and its fix

On Windows, the same test failed in a different way. `os.tmpdir()` is on drive C: and the extracted application was on
drive D:.

* `path.relative` across drives returns an absolute path, not one starting with `..`. The test's "outside the
  application folder" assertion was therefore false, although the results **were** outside.
* The runner itself already treated a cross-drive path correctly.
* The assertion now also accepts an absolute relative path, which means another drive. Its meaning is unchanged: the
  results must not be inside the application folder.
* The ZIP was rebuilt with this one change and validated again (repository copy of this report).

### 1.3 Skipped tests

The 97 skipped tests are exactly the same tests that are skipped on the Milestone 4.0 baseline on the same machine.
The lists were compared by name and are identical. They need Windows, .NET or Mono, or a display. The one skipped
compatibility test (`solver-tree`) is skipped on the baseline as well.

No test was deleted, converted to skipped, or had its expected result changed. The 40 new tests are additions.

## 2. Baseline comparison

* All 994 tests that pass on the Milestone 4.0 baseline still pass.
* There are 0 new failures. The one first-run failure was in a new test and is fixed (section 1.1).
* All seven executables are byte-identical to Milestone 4.0. `make-release-0370m1.py record` refuses anything else.
* The EightMax 5.1 engine is unchanged.

## 3. What the new tests establish (Linux)

* **Configuration**
  * All four formats validate.
  * Malformed, contradictory and unsupported configurations are refused with specific error codes.
* **Starting pot**
  * The starting pot is computed: eight-max tournament 2.3 BB, six players 2.1 BB.
* **Persistence**
  * Save/load round-trips.
  * Corrupted and wrong-schema files are refused.
  * Legacy settings migrate without modifying the input.
* **Positions**
  * Positions, blinds, button, heads-up and the preflop and postflop orders agree with the independent hand ledger for
    every dealer position at 6-max and 8-max.
  * This holds with empty, eliminated, folded and all-in seats, and over button rotation.
  * The big blind is never omitted.
  * The 5.24 label mapping is explicit for 2 to 8 players and refuses malformed tables.
* **Game state**
  * Random hands in all four formats pass state and transition validation.
  * Serialization is deterministic and round-trips.
  * Invalid and stale states are refused.
* **Engine separation**
  * No process, file or network access in the new modules.
  * They start without EightMax 5.24.
  * No 5.24 file is shipped.
  * Native decision execution is disabled and frozen.
  * Adapters are selected by version and build.
  * Mock adapters work.
  * Solver files are unchanged.
* **Dashboard**
  * Browser check (Chromium, Playwright, Linux): the Game format panel opens, switches format, handles empty seats
    (7 players: 2.2 BB), saves and reloads, with no console error.

## 4. Windows evidence

The Windows CI workflow `.github/workflows/windows-0370-m1.yml` validates the
exact committed ZIP (SHA-256 checked) with these jobs:

* package verification;
* the Linux suite of 0.37.0 and of Milestone 4.0 on the same machine;
* `RUN-0370-MILESTONE1-TESTS.cmd F` at 100 % and 125 % display scaling, watching for engine processes and for files
  written inside the application folder;
* application startup (`RUN-0362-MILESTONE3.1-TESTS.cmd B`);
* full acceptance of 0.37.0 and of the Milestone 4.0 ZIP (`RUN-0362-MILESTONE3.1-TESTS.cmd C`).

### 4.1 Run 47153209422 (first package, SHA-256 4f99e2b0...)

* **Linux suite:** as in 4.3.
* **Startup:** PASS.
* **Launcher at 100 % and 125 %:** FAIL. Startup 6/6 and compatibility 192/192 passed; architecture was 39/40. The one
  failure was the cross-drive assertion described in 1.2, which is a test defect and not a product defect.
* **Two CI-check defects** were found in the same jobs:
  * The "files written inside the application folder" check compared timestamps. The extracted files carry the ZIP's
    fixed future timestamp, so it counted all 1,507 files. It now compares against a snapshot taken before the run.
  * The engine-process watcher flagged two `mwcli` processes. They were the bundled 5.1 `native\mwcli.exe`, used by
    the unchanged `solver-tree` suite. The watcher now records the path and SHA-256 of each process, and allows only
    that file.
* **Outcome:** the ZIP was rebuilt (second package, `3db310e0...`), with no product change.
* **Full-acceptance jobs of this run:** both finished, and they tested the first package.

### 4.2 Run 47154649614 (second package)

See the summary table. Every Windows job passed.

**Display scaling of the launcher jobs** (`tests\windows\M32-Display.ps1`): 1920 x 1080 at 100 % and at 125 %. Both
were reported as achieved.

**Full acceptance, 0.37.0 compared with Milestone 4.0 on the same run and runner type:**

| Stage | 0.37.0 | Milestone 4.0 |
|---|---|---|
| environment / integrity / dependencies | 9 / 10 / 6 pass | 9 / 10 / 6 pass |
| unit (complete suite on Windows) | 1,084 passed, 0 failed, 47 skipped | 1,044 passed, 0 failed, 47 skipped |
| host start | 86 pass, 5 skipped | 86 pass, 5 skipped |
| lifecycle A-K | 13 pass | 13 pass |
| gameplay T1-T6, T5P | 9 pass | 9 pass |
| multi-table 1, 2, 5, 8 tables | 6 pass | 6 pass |
| cleanup | 3 pass | 3 pass |
| **total** | **143 / 0 / 0 / 5** | **143 / 0 / 0 / 5** (the Milestone 4.0 release figure) |

The 40 additional unit tests are the new Milestone 1 tests.

### 4.3 Linux complete suite on GitHub-hosted Ubuntu (Mono, Xvfb, Openbox, concurrency 4)

| Run | 0.37.0: tests / pass / fail / skip | failing (0.37.0) | 4.0: tests / pass / fail / skip | failing (4.0) |
|---|---|---|---|---|
| 47153209422 | 1,131 / 1,072 / 1 / 58 | runner-0362m31 scenario M (host: "Port 48713 ... already in use") | 1,091 / 1,031 / 2 / 58 | http-029 corpus; runner-0362m31 scenario M |
| 47154649614 | 1,131 / 1,071 / 2 / 58 | http-029 corpus ("abort_thre" ... is not valid JSON); windows-repairs-028 503 host-stopping (session file not written) | 1,091 / 1,032 / 1 / 58 | input-driver-035 cancel |
| 47158393195 | 1,131 / 1,071 / 2 / 58 | http-029 corpus; windows-repairs-028 shutdown | 1,091 / 1,031 / 2 / 58 | windows-repairs-028 shutdown and 503 |
| 47158393195, files run alone | http-029 and windows-repairs-028: pass 3 of 3 | - | the same files: pass 3 of 3 | - |

About these failures:

* They are timing-sensitive tests of the Mono-hosted desktop host and input driver under parallel load.
* They fail in the unchanged Milestone 4.0 tree on the same machines at the same rate.
* Milestone 4.0 documented the same signatures: "abort_thre" in the Mono helper output, and a host session file
  written late.
* No file they touch was changed in Milestone 1.
* They are not counted as Milestone 1 regressions. They are also not claimed fixed.

## 5. New regressions

**None found.**

* On Windows, the 0.37.0 full acceptance equals the Milestone 4.0 result on the same run (143 / 0 / 0 / 5).
* On Linux, the only failures are the intermittent ones in 4.3. They occur equally in the 4.0 tree, and the failing
  files pass alone.

**Known Milestone 4.0 defects:**

* seat-state contradictions;
* untracked-hand refusals;
* unconfirmed input;
* a cross-window mouse press;
* deadline misses.

None of them occurred in these CI runs. However, the CI does not run the long 30-minute multi-table workloads in which
Milestone 4.0 observed them, so this is **not** evidence that they are repaired. They remain open.

## 6. Remaining work

1. Run `RUN-0370-MILESTONE1-TESTS.cmd` (F) on the target PC and send back the diagnostic ZIP. If you want, also run
   the unchanged Milestone 4.0 checks there (`RUN-M4-PERFORMANCE-TEST.cmd` A and B).
2. Keep the known Milestone 4.0 defects under observation. They were not reproduced or repaired in this milestone (see
   the development report, section 9).
3. Complete the deferred items in the development report, section 8.
