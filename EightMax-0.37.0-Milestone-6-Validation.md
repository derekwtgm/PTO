# EightMax Test Workbench 0.37.0 Milestone 6: validation report

This report gives the results of the Milestone 6 ZIP on Linux and on GitHub-hosted Windows runners. The development report inside the ZIP was written before these runs and points here.

**Where the tests ran.** GitHub-hosted `windows-latest` (Windows Server 2025 Datacenter; Intel Xeon Platinum 8573C, 2 cores / 4 logical processors; 16 GB; no GPU; one Hyper-V virtual display) and `ubuntu-latest`, plus a Linux container during development. **The target PC (Windows 11 Home, i7-13700F, RTX 4060 Ti, 3840 × 2160 at 125 %) was not tested, and no 4K display was tested.**

## 1. The final package

| | |
|---|---|
| ZIP | `EightMax-Test-Workbench-0.37.0-Milestone-6.zip` |
| SHA-256 | `28f366cb211f1df545428ad7eebbe7f85bcc8b84ea91664602f9e469cdd43947` |
| size | 82,822,620 bytes; 1,703 entries |
| commit tested | `f7a26d04` |
| final CI run | [47435354153](https://github.com/derekwtgm/PTO/actions/runs/47435354153) |
| embedded engine | EightMax 5.1 `native/mwcli.exe`, SHA-256 `b3e675bf...ab2f72`, unchanged from Milestone 5 |
| baseline | Milestone 5 ZIP `db524a4b...8de829`, CI run 47359422143 |

## 2. All Milestone 6 CI runs

Every run is listed; none was discarded.

| run | ZIP | why | conclusion |
|---|---|---|---|
| [47404697392](https://github.com/derekwtgm/PTO/actions/runs/47404697392) | (build) | Windows build of the executables (recorded in the ZIP's build identity) | success |
| [47412019320](https://github.com/derekwtgm/PTO/actions/runs/47412019320) | 1st | first full matrix | failure: startup, full (Milestone 6), the three launchers and the Milestone 6 Linux suite (root cause 11: the Milestone 3.1 runner checked the rebuilt executables against an old record); dialog (root cause 12); 13 sustained workloads (root causes 13–16); 3840 × 2160 refused by the display |
| [47413773310](https://github.com/derekwtgm/PTO/actions/runs/47413773310) | 2nd | package, startup and dialog jobs only | failure: the dialog test could not read the warning box, the edit text or the check box (test defect; root cause 12, second round; the dialog itself behaved correctly). Package and startup passed |
| [47416311301](https://github.com/derekwtgm/PTO/actions/runs/47416311301) | 3rd | after root causes 11–15 | failure: 11 of 20 sustained workloads passed |
| [47418151385](https://github.com/derekwtgm/PTO/actions/runs/47418151385) | Milestone 5 and 3rd | A/B comparison for root cause 16 | failure: all 4 workloads, Milestone 5 included |
| [47426575611](https://github.com/derekwtgm/PTO/actions/runs/47426575611) | 4th | after root causes 17 and 18 | failure: 14 of 20 sustained workloads passed |
| [47435354153](https://github.com/derekwtgm/PTO/actions/runs/47435354153) | 5th, final | after root cause 20 | **failure: 15 of 20 sustained workloads passed or warned; the 5 failures are root cause 16 (open)** |

## 3. The final run, job by job

| job | result | detail |
|---|---|---|
| package | PASS | 1,703 entries, every CRC correct, the embedded engine unchanged |
| linux | success (job) | the runner's Linux parts pass. Milestone 6 complete suite: 1,337 tests, 1,285 passed, **1 failed**, 51 skipped; the failed test (`windows-repairs-028` capture self-test) **passed alone 3 of 3** in both the Milestone 6 and Milestone 5 trees. Milestone 5 complete suite: 1,293 tests, 1,242 passed, 0 failed, 51 skipped |
| startup | PASS | 115 passed, 0 failed, 0 warnings, 5 skipped |
| dialog | PASS | Milestone 6 setup dialog: 14 steps, every step passed; 89 accessible elements read through UI Automation; the test stopped only the 5 processes it saw start. The Milestone 5 dialog test (regression, eight-max) passed 14 of 14 |
| profile | PASS | the offline per-frame profile, Milestone 5 and Milestone 6, 3 runs each (section 5) |
| launcher, 1920 × 1080 at 100 %, Normal speed | PASS | `RUN-0370-MILESTONE6-TESTS.cmd` I (everything) |
| launcher, 1920 × 1080 at 125 %, Fast speed | PASS | the same at 125 % (monitor DPI 120) |
| launcher, 1920 × 1080 at 125 %, Custom 1,600 px/s | PASS | the same with a custom speed |
| full acceptance, Milestone 6 | PASS | 144 passed, 0 failed, 0 warnings, 5 skipped; complete suite inside it 1,281 passed, 0 failed |
| full acceptance, Milestone 5 (regression) | PASS | 143 passed, 0 failed, 0 warnings, 5 skipped; complete suite inside it 1,238 passed, 0 failed |
| sustained, 20 workloads | 13 pass, 2 warning, 5 fail | section 4 |

**Launcher parts.** Each of the three launcher jobs passed every part:
- the release checks: the package verifies 1,702 of 1,702 listed files; one version, 0.37.0; every executable is the one recorded; the press interlock and the bundled-simulator-only rule are present in the driver; mouse speed inside 400–2,800 px/s; no solver connected and decision execution disabled;
- every Milestone 6 test group;
- three real-window fault scenarios;
- the per-frame profile;
- the Windows part: 2 real tables with every fault (close and reopen, emergency stop, minimise, move / resize, focus loss, host outage). It recorded 0 incorrect actions, 0 violations, and 0 rejected presses that the simulator applied.

M6 process ownership: 8 passed, 0 failed, on each desktop. At the end of each run, cleanup stopped only processes it had verified as its own.

**Engine processes.** Each launcher job saw only the bundled `native\mwcli.exe` (2 per desktop, SHA-256 `b3e675bf...`). No other engine and no external poker application ran.

**The oracle matrix line "FAIL (exit 1)" in the launcher log.** This is the documented exit code of `tools/state-oracle-0370m6.cjs`, not a failed check. The tool exits 1 whenever it counts persistent stalls in any mode. All 88 stalls it counted were under deliberately sparse or gapped sampling, where the tracker refuses hands whose opening it never saw, instead of guessing. The launcher judges the counts that must be zero:
- stalls with every frame or late frames read: 0;
- silent contradictions: 0;
- hands left untracked although their opening was read: 0;
- audit problems: 0.

TEST-EXPECTATION-CHANGES section 7 explains this judgement.

**The `Zone.Identifier` line in the transcripts.** It is a PowerShell check for a download mark on a file that has none. The Milestone 5 transcripts contain the same line, and it does not affect any check.

## 4. Sustained workloads in the final run

The sustained-testing report lists every attempt in every run. In the final run, criteria C apply as follows:

- **1 and 2 tables, 10 minutes:** 10 of 10 passed. This covers tournament and cash, six-max and eight-max, Normal 1,200 px/s, Fast 2,000 px/s and Custom 1,600 px/s.
- **Time-based tournaments with breaks, 2 tables, 40 minutes:** both ended with a warning, not a failure. Warning-only checks did not hold:
  - on each table, one press did not raise its click (classified `rejected`; the simulator agrees it was not applied);
  - in eight-max, one operation was `unconfirmed`, with its evidence kept.
- **5 and 8 tables, 30 minutes:** 3 of 8 passed (`c6-8x30`, `c8-8x30`, `t8-5x30`). The other five (`c6-5x30`, `c8-5x30`, `t6-5x30`, `t6-8x30`, `t8-8x30`) failed only on root cause 16: a press that Windows did not deliver as a click on the button. Each such press was classified `rejected`, the simulator confirms that none was applied, nothing was repeated, and the table was paused for the operator. `t6-5x30` also had one "fetch failed" on a click; it was classified "possibly delivered", and the simulator shows it was not applied.
- **Hard limits A1–A7:** 0 in every workload. That means no press reached another window, no incorrect action or invalid wager, no unauthorised termination, no unresolved contradiction and no audit problem.
- **Memory:** every judged process stayed within the limits.

In the five runs on Milestone 6 ZIPs, no `rejected` press had been applied under the repaired reconciliation rule. Rejected presses per confirmed actions, by run:
- run 47412019320: 22 of 27,101;
- run 47416311301: 21 of 27,001;
- run 47426575611: 8 of 27,206;
- run 47435354153: 17 of 27,196.

## 5. Performance (Windows, final run)

The profile job ran the per-frame profile on the offline fixtures, 3 times for each ZIP, on the same runner. Its table is in `m370m6-evidence/windows-ci-47435354153/profile/profile-comparison-table.md`.

| format | Workbench time per frame, Milestone 5 | Milestone 6 | change | frames | refused |
|---|---|---|---|---|---|
| tournament six-max | 25.7 ms | 1.7 ms | −93 % | 137 / 137 | 0 / 0 |
| tournament eight-max | 12.0 ms | 1.8 ms | −85 % | 68 / 68 | 0 / 0 |
| cash six-max | 46.5 ms | 1.7 ms | −96 % | 800 / 800 | 0 / 0 |
| cash eight-max | 17.8 ms | 2.0 ms | −89 % | 800 / 800 | 0 / 0 |

This agrees with runs 47412019320 and 47416311301 (85–97 % faster, see the baseline performance comparison). The same frames were read and refused, so no check was removed to gain speed. End-to-end throughput on real windows did not change (80–83 actions per minute in the A/B run), because the scheduling delay dominates.

## 6. Regressions from earlier milestones (brief §12)

- The Milestone 5 full acceptance on the same runners passed: 143 checks, 0 failed.
- The Milestone 6 full acceptance runs every Milestone 1–5 check with its original pass condition: 144 passed, 0 failed.
- The Milestone 5 complete suite on Linux: 0 failures.
- No test was disabled and no acceptance requirement was weakened. TEST-EXPECTATION-CHANGES lists every changed expectation and why; each one is stricter or adds a check.
- Linux, under concurrency: the Milestone 6 suite had one failure, the `windows-repairs-028` capture self-test. Run alone, it passed 3 of 3 in both trees. The same test file fails in the development container with `spawn openbox ENOENT` because openbox is not installed there; the Milestone 5 tree fails in the same way. CI installs openbox.

## 7. Root causes at the end of Milestone 6

The root cause analysis gives details.

| # | | state |
|---|---|---|
| 11–15 | runner and test-tool defects found by the first sustained run | repaired, with tests |
| 16 | presses never received as a click under 5- and 8-table load | **open, cause not established**. The Milestone 5 baseline shows it too (A/B run). Handled safely: never applied, never repeated, table paused |
| 17 | break time counted as a stall | repaired, with a test; verified in run 47426575611 |
| 18 | the oracle cross-check counted a flagged entry with no recorded action as wrong | repaired, with a test; verified in run 47426575611 |
| 19 | memory slope of the test harness's own process | seen in run 47416311301 only; not repeated in the later runs; the criterion was kept |
| 20 | a click refused as `host-busy` before the host read it was classified "possibly delivered" | classification repaired, with a test; no `host-busy` pause in the final run. The contention for the desktop host's 8 connections is **not** removed |
| — | "fetch failed" between the harness and the local host | **cause not established**; 4 in run 47426575611 (`t8-8x30`), 1 in the final run (`t6-5x30`); no such click was applied |

**Deferred test P3** (5 and 8 tables for 30 minutes on the target PC): root cause 16 is expected to remain possible there. Whether a faster machine sees it less often is not known.

## 8. Things this report does not claim

- That root cause 16 or "fetch failed" is repaired.
- That anything ran on the target PC or at 3840 × 2160. In run 47412019320 the virtual display refused 3840 × 2160 (`DISP_CHANGE_BADMODE`). The final run used 1920 × 1080 at 100 % for the sustained and full-acceptance jobs, and 125 % on two launcher jobs. The deferred-tests report lists what still needs the physical machine.
- That a short clean run proves an intermittent defect gone. Each count above comes with the number of operations it was observed over.

## 9. Privacy note on inherited files

21 files inherited from releases 0.31–0.36 contain the CI runner's user name or a local scratch path. They are evidence and test fixtures that were copied into the ZIP before Milestone 6. They are unchanged, because release integrity hashes them. Milestone 6 adds no such file. The Milestone 6 evidence folders in this repository were redacted.

## 10. Evidence

- `m370m6-evidence/windows-ci-<run>/<job>/`: the small result files of every run, redacted. Screenshots, raw oracle logs and binaries stay on the result branches.
- `m370m6-evidence/sustained-attempts.json`: every sustained attempt.
- `WINDOWS-VALIDATION-0.37.0-M6.json`: a machine-readable summary of the final run.
