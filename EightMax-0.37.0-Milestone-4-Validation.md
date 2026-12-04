# EightMax Test Workbench 0.37.0 Milestone 4: validation

**Release:** `EightMax-Test-Workbench-0.37.0-Milestone-4.zip`, SHA-256 `5f962acb1f82810a4a4163491e9435a616f3c374b87b6c0453b285489624ab5d`, 1,649 entries, commit `ccd3e22` on `workbench-0370-milestone-4`.

**Where the tests ran.**
- Linux development container.
- GitHub-hosted runners: `windows-latest` (Windows Server 2025, one virtual display) and `ubuntu-latest`.
- **Nothing ran on your computer.** The tests that need it are listed in `EightMax-0.37.0-Milestone-4-Deferred-Tests.md`, and none of them is reported as passed.

**Windows CI run:** [47262300569](https://github.com/derekwtgm/PTO/actions/runs/47262300569). Results are on the branches `m4-0370-results/47262300569-*`; curated copies are in `m370m4-evidence/windows-ci-47262300569/`.

## 1. Summary

| area | result |
|---|---|
| package: the committed ZIP against its SHA-256 file, strict verification from a fresh extraction | PASS |
| Linux: complete `node --test` suite of the Milestone 4 ZIP | 1,255 tests: 1,203 passed, **1 failed** (`http-029`, timing; section 2), 51 skipped |
| Linux: complete suite of the Milestone 3 ZIP, same job | 1,206 tests: 1,156 passed, 0 failed, 50 skipped |
| Linux: runner `tools/m4-0370-tests.cjs --mode all` | PASS. The windows part was NOT RUN (it needs Windows). |
| `RUN-0370-MILESTONE4-TESTS.cmd G` on Windows, 1920 × 1080 / 100 % | PASS (section 3) |
| the same, 1920 × 1080 / 125 % | PASS |
| the same, requested at 3840 × 2160 / 125 % | PASS, but **at 1024 × 768 / 125 %**: the virtual display does not offer 3840 × 2160 (`DISP_CHANGE_BADMODE`) |
| Engine management dashboard section (Chromium via Playwright), Windows and Ubuntu | PASS on both: 41 passed, 0 failed, 1 skipped (section 4) |
| startup checks of the extracted ZIP on Windows | PASS: 114 passed, 0 failed, 5 skipped |
| full acceptance (`RUN-0362-MILESTONE3.1-TESTS.cmd C`), Milestone 4 ZIP | PASS: 143 / 0 / 0 / 5 |
| full acceptance, Milestone 3 ZIP | PASS: 143 / 0 / 0 / 5 (identical) |
| gameplay: eight-max tournament campaign and stability, real windows, capture and input | PASS: campaign 8 of 8 checks, stability 6 of 6 |
| gameplay: six-max cash, real windows, capture and input (2 tables, straddle, rake, rebuys, top-ups, seat changes) | PASS: 10 of 10 checks, at least 120 hands, no incorrect action or invalid wager, accounting reconciled, independent audit of 122 hands with 0 problems |

## 2. Linux

| run | result |
|---|---|
| development container, complete suite (before packaging) | 1,255 tests: 1,156 passed, 1 failed, 98 skipped. The failure was `release-032` "shared memory scales", a memory measurement taken while the runner ran in parallel (shared +188 MB against private copies +373 MB). Alone, the file passed 3 times out of 3. |
| development container, M4 suites with Playwright | 49 tests, 0 failed, including the Engine management browser test |
| development container, runner `all` with the **real unpacked EightMax 5.25 folder** | PASS. Folder: EightMax 5.25 build `4479fa8a974291e7` verified, 113 strategy databases. Windows part NOT RUN. |
| development container, all 113 databases of the real 5.25 release | 60 structurally valid, 36 valid with warnings, 17 not validated (EMZ1, not decoded), **0 invalid**; `gtoClaim` and `accuracyVerified` false in every report (`m370m4-evidence/real-525-validation/`) |
| CI job `linux`, complete suite of the Milestone 4 ZIP | 1 failure: `http-029` "every corpus request gets its expected status", where a response body was cut short (`"abort_thre"... is not valid JSON`). Alone, the file passed 3 times out of 3 in both ZIPs. The same kind of host timing failure happened in Milestone 3 CI (`http-029`, `input-driver-035`, `windows-repairs-028`). Milestone 4 does not change the host or `http-029`. |

More tests are skipped in the development container than in CI, because tests that need the bundled Windows tools or Mono skip there.

Between the complete development run and packaging, two files changed: the analytics fixture had its build-folder paths replaced with `<build-dir>/`, and its README line was updated. Afterwards the Milestone 4 suites, `release-consistency` and `engine-separation-0370m1` were rerun (62 tests, 0 failed), and CI ran the complete suite on the packaged ZIP.

## 3. `RUN-0370-MILESTONE4-TESTS.cmd G` on Windows

The launcher was started non-interactively with the shipped identity-only 5.25 folder (`examples/engine-fixtures/engine-folders/eightmax-5.25-identity-only`). The real 5.25 release is not available to CI.

On each desktop:

- **startup:** 7 of 7, including:
  - the Milestone 4 modules and three profiles side by side;
  - no engine registered and decision execution disabled;
  - 5.24 and 5.25 neither shipped nor connected;
  - the embedded 5.1 verified unchanged by static inspection.
- **engine:** compatibility 9 / 0, inspector 7 / 0 / 1 skipped, isolation 5 / 0. The Engine management browser test was SKIPPED inside the launcher (the bundled runtime has no Playwright); it ran in the dashboard jobs (section 4).
- **strategy:**
  - the strategy-import suite, 12 / 0;
  - 36 shipped fixtures imported with the originals preserved byte for byte: 31 valid, 4 valid with warnings, 1 not validated;
  - a corrupted copy of a native state was reported invalid and not repaired.
- **interface:** 7 / 0.
- **regression:** 38 suites of Milestones 3, 2, 1 and 4.0, all passed.
- **folder:** the identity-only folder was verified as 5.25 build `4479fa8a974291e7`. Its single problem is the four programs it does not contain, which it reports as missing. Nothing was started.
- **windows:** the Milestone 3 regression with real simulator windows (cash six-max and eight-max, 2 tables, 150 hands each, then tournaments; autoplay, the mouse not moved) passed.

**Engine process watch.** The only engine program that ran during the launcher was the embedded EightMax 5.1 (`native\mwcli.exe`, SHA-256 `b3e675bf…2f72`), used by the existing regression suites as in earlier milestones. No EightMax 5.24 or 5.25 program ran (none is shipped).

Display settings actually achieved (`display.json` per job):

| requested | achieved |
|---|---|
| 1920 × 1080 / 100 % | 1920 × 1080 / 100 % |
| 1920 × 1080 / 125 % | 1920 × 1080 / 125 % (monitor DPI 120) |
| 3840 × 2160 / 125 % | **1024 × 768 / 125 %**: resolution not available, scaling set |

The full acceptance and gameplay jobs ran at 1920 × 1080 / 100 %. **4K at 125 %, as on the target PC, is untested** (deferred test D3).

## 4. Engine management section (dashboard jobs)

On `windows-latest` and `ubuntu-latest`, `START.html` was opened in Chromium with every outside request blocked. The test then:

1. inspected the identity-only 5.25 folder, which was verified with its missing programs shown;
2. inspected the Workbench's own `native` folder, verified as 5.1;
3. registered both side by side, without the registration selecting anything;
4. selected one for offline study inspection;
5. validated a study result, a fixture, a native state and its spec, all structurally valid with `gtoClaim` and `accuracyVerified` false and the disclaimer shown;
6. checked a game format against the selected engine;
7. removed one installation.

Execution stayed disabled throughout, no network request was made, and there were no page errors. The other M4 and isolation suites passed in the same job: 41 passed, 0 failed, 1 skipped.

## 5. Milestone 4 versus Milestone 3

| | Milestone 4 ZIP | Milestone 3 ZIP |
|---|---|---|
| full acceptance (same run) | 143 / 0 / 0 / 5 | 143 / 0 / 0 / 5 |
| Linux complete suite | 1,203 passed, 1 failed (timing, passes alone) | 1,156 passed, 0 failed |
| Windows executables | identical (SHA-256 in `BUILD-IDENTITY-0.37.0-Milestone-4.json`) | |
| embedded 5.1 `native/mwcli.exe` | identical | |

Milestone 4 adds 111 files and changes 12; none is removed (`m370m4-overlay/CHANGED.txt`). No gameplay, capture or input module changed.

## 6. What this validation does not show

- **No GTO or accuracy claim.** Structural validation says nothing about accuracy, and no strategy is claimed to be GTO.
- **The real 5.25 folder on Windows.** It was inspected on Linux only; on Windows and on your PC this is deferred (D1, D2).
- **4K.** 3840 × 2160 at 125 % could not be set on the hosted runners.
- **Nothing on your PC.** No test ran there.
